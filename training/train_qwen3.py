#!/usr/bin/env python3
"""
Fine-tune Qwen3-1.7B with QLoRA (4-bit NF4 + BF16) on obwody verified tool-calling trajectories.
Tuned specifically for an NVIDIA RTX 4060 (8 GB VRAM, Ada Lovelace) on Windows or Linux.

Usage:
  python training/train_qwen3.py
  python training/train_qwen3.py --epochs 3 --max-len 2560
"""

from __future__ import annotations

import argparse
import gc
import inspect
import json
import os
from pathlib import Path

import torch
from datasets import Dataset
from peft import LoraConfig, PeftModel, get_peft_model, prepare_model_for_kbit_training
from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
    BitsAndBytesConfig,
    TrainingArguments,
)
from trl import SFTConfig, SFTTrainer


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Fine-tune Qwen3-0.6B for obwody tool-calling assistant")
    p.add_argument("--base-model", default="Qwen/Qwen3-0.6B")
    p.add_argument("--train-file", default="training/data/train.jsonl")
    p.add_argument("--eval-file", default="training/data/eval.jsonl")
    p.add_argument("--out-dir", default="training/out")
    p.add_argument("--epochs", type=float, default=3.0)
    p.add_argument("--lr", type=float, default=2.5e-4)
    p.add_argument("--batch-size", type=int, default=2)
    p.add_argument("--grad-accum", type=int, default=4)
    p.add_argument("--max-len", type=int, default=2560)
    p.add_argument("--lora-r", type=int, default=32)
    p.add_argument("--lora-alpha", type=int, default=64)
    return p.parse_args()


def load_jsonl(path: Path) -> list[dict]:
    rows = []
    with path.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows


def format_examples(rows: list[dict], tokenizer, shared_tools: list[dict] | None = None) -> Dataset:
    texts = []
    for row in rows:
        rendered = tokenizer.apply_chat_template(
            row["messages"],
            tools=row.get("tools") or shared_tools,
            tokenize=False,
            add_generation_prompt=False,
        )
        texts.append({"text": rendered})
    return Dataset.from_list(texts)


def main() -> None:
    args = parse_args()
    train_path = Path(args.train_file)
    eval_path = Path(args.eval_file)
    out_dir = Path(args.out_dir)
    lora_dir = out_dir / "lora_adapter"
    merged_dir = out_dir / "merged_hf"
    out_dir.mkdir(parents=True, exist_ok=True)

    if not train_path.exists():
        raise FileNotFoundError(
            f"Missing {train_path}. Generate it first with: npm run ai:dataset"
        )

    use_bf16 = torch.cuda.is_available() and torch.cuda.is_bf16_supported()
    compute_dtype = torch.bfloat16 if use_bf16 else torch.float16
    print(f"[train] CUDA={torch.cuda.is_available()} | GPU={torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU'} | bf16={use_bf16}")

    tokenizer = AutoTokenizer.from_pretrained(args.base_model, trust_remote_code=True)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token
    tokenizer.padding_side = "right"

    print(f"[train] Loading dataset from {train_path} ...")
    tools_path = train_path.parent / "tools.json"
    shared_tools = json.loads(tools_path.read_text(encoding="utf-8")) if tools_path.exists() else None
    train_rows = load_jsonl(train_path)
    eval_rows = load_jsonl(eval_path) if eval_path.exists() else []
    train_ds = format_examples(train_rows, tokenizer, shared_tools)
    eval_ds = format_examples(eval_rows, tokenizer, shared_tools) if eval_rows else None
    print(f"[train] Examples: train={len(train_ds)}, eval={len(eval_ds) if eval_ds else 0}")

    bnb_config = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_use_double_quant=True,
        bnb_4bit_compute_dtype=compute_dtype,
    )

    print(f"[train] Loading {args.base_model} in 4-bit NF4 ...")
    from_pretrained_kwargs = dict(
        quantization_config=bnb_config,
        device_map={"": 0} if torch.cuda.is_available() else "auto",
        trust_remote_code=True,
        attn_implementation="sdpa",
        use_kernels=False,
    )
    try:
        model = AutoModelForCausalLM.from_pretrained(args.base_model, **from_pretrained_kwargs)
    except TypeError:
        from_pretrained_kwargs.pop("use_kernels", None)
        model = AutoModelForCausalLM.from_pretrained(args.base_model, **from_pretrained_kwargs)
    model.config.use_cache = False
    model = prepare_model_for_kbit_training(model, use_gradient_checkpointing=True)

    lora_cfg = LoraConfig(
        r=args.lora_r,
        lora_alpha=args.lora_alpha,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=[
            "q_proj",
            "k_proj",
            "v_proj",
            "o_proj",
            "gate_proj",
            "up_proj",
            "down_proj",
        ],
    )
    model = get_peft_model(model, lora_cfg)
    model.print_trainable_parameters()

    sft_kwargs = dict(
        output_dir=str(out_dir / "checkpoints"),
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        per_device_eval_batch_size=1,
        gradient_accumulation_steps=args.grad_accum,
        learning_rate=args.lr,
        lr_scheduler_type="cosine",
        warmup_steps=30,
        weight_decay=0.01,
        logging_steps=10,
        save_strategy="epoch",
        eval_strategy="epoch" if eval_ds is not None else "no",
        bf16=use_bf16,
        fp16=not use_bf16 and torch.cuda.is_available(),
        optim="paged_adamw_8bit" if torch.cuda.is_available() else "adamw_torch",
        gradient_checkpointing=True,
        gradient_checkpointing_kwargs={"use_reentrant": False},
        report_to="none",
        dataset_text_field="text",
        max_length=args.max_len,
        max_seq_length=args.max_len,
        packing=False,
    )

    valid_sft_params = set(inspect.signature(SFTConfig.__init__).parameters.keys())
    if "max_length" in valid_sft_params and "max_seq_length" in valid_sft_params:
        sft_kwargs.pop("max_seq_length", None)
    filtered_sft_kwargs = {k: v for k, v in sft_kwargs.items() if k in valid_sft_params}
    train_args = SFTConfig(**filtered_sft_kwargs)

    trainer_params = set(inspect.signature(SFTTrainer.__init__).parameters.keys())
    trainer_kwargs = dict(
        model=model,
        args=train_args,
        train_dataset=train_ds,
        eval_dataset=eval_ds,
    )
    if "processing_class" in trainer_params:
        trainer_kwargs["processing_class"] = tokenizer
    elif "tokenizer" in trainer_params:
        trainer_kwargs["tokenizer"] = tokenizer

    trainer = SFTTrainer(**trainer_kwargs)

    print("[train] Starting QLoRA fine-tuning ...")
    trainer.train()

    print(f"[train] Saving LoRA adapter -> {lora_dir}")
    trainer.model.save_pretrained(str(lora_dir))
    tokenizer.save_pretrained(str(lora_dir))

    # Free VRAM completely before FP16 merge on CPU so 8GB VRAM never OOMs
    del trainer
    del model
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()

    print(f"[merge] Merging LoRA adapter into FP16 HuggingFace weights -> {merged_dir}")
    merge_kwargs = dict(
        torch_dtype=torch.float16,
        device_map="cpu",
        trust_remote_code=True,
        use_kernels=False,
    )
    try:
        base_fp16 = AutoModelForCausalLM.from_pretrained(args.base_model, **merge_kwargs)
    except TypeError:
        merge_kwargs.pop("use_kernels", None)
        base_fp16 = AutoModelForCausalLM.from_pretrained(args.base_model, **merge_kwargs)
    merged = PeftModel.from_pretrained(base_fp16, str(lora_dir))
    merged = merged.merge_and_unload()
    merged.save_pretrained(str(merged_dir), safe_serialization=True, max_shard_size="4GB")
    tokenizer.save_pretrained(str(merged_dir))

    # Write ready-to-use Ollama Modelfile alongside output
    modelfile = out_dir / "Modelfile"
    modelfile.write_text(
        'FROM ./obwody-qwen3-0.6b-Q4_K_M.gguf\n'
        'PARAMETER temperature 0.4\n'
        'PARAMETER top_p 0.9\n'
        'PARAMETER num_ctx 8192\n',
        encoding="utf-8",
    )

    print(f"[done] Merged FP16 model ready at: {merged_dir}")


if __name__ == "__main__":
    main()
