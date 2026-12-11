# ReWearX AI Engine: Model Evaluation Figures

All figures are generated from metrics that were recorded during training. Nothing is simulated or estimated.

## Figures

| File | What it shows | Model | Data |
|---|---|---|---|
| `01_training_curves_vision_finetune.png` | Training loss, validation product-type accuracy and average macro-F1 per epoch (3 epochs) | `local_clip_vit_b32` (experimental CLIP vision fine-tune, 1 unfrozen block) | 1,280-image subset of `ds-20261203-v32` |
| `02_model_version_progression.png` | Product-type top-1 accuracy and macro-F1 for each model version | v32 baseline → v37 production | v32–v36: `scraped_test` (n=891); v37: v37 test split (n=940) |
| `03_v37_metrics_per_task.png` | Top-1 accuracy and macro-F1 for product type and all 11 attributes | `ds-20261207-v37-prod-ensemble` (**production**) | v37 test split |
| `04_v37_product_type_f1_per_class.png` | F1 for each of the 36 product types | **production** v37 | v37 test split |
| `05_confusion_matrices_attributes_v32.png` + `confusion_matrices/cm_*.png` | Confusion matrices for the 11 attribute heads | v32 baseline | `ds-20261203-v32` validation split |

## Tables

- `v37_metrics_per_task.csv`: samples, top-1, top-3, macro precision/recall/F1, weighted F1 and ECE for each task.
- `v37_product_type_per_class.csv`: support, precision, recall and F1 for each product type.
- `raw_data/`: the original JSON files the figures were drawn from.

## Limitations (state these in the report)

1. **No per-epoch log exists for the production v37 model.** The v37 heads were trained on cached CLIP embeddings, and the training script saved only final metrics. Figure 01 comes from an earlier experimental run, the only one that kept epoch history.
2. **No product-type confusion matrix was ever saved**, and no confusion matrix exists for v37. The saved confusion matrices belong to the v32 baseline attribute heads. A v37 confusion matrix needs the v37 test images (`rewearx-dataset-crawler/data/exports/ds-20261207-v37`), which aren't on this machine.
3. Labels are **weak labels** taken automatically from product metadata, not human-verified ground truth.
4. Classes with very few test images (n ≤ 4) give unstable per-class scores. Three classes (lehenga, midi dress, traditional waistcoat) have no test images at all.
5. The v37 point in figure 02 uses a different, rebuilt test split from v32–v36, so that step isn't a strictly like-for-like comparison.

## Sources

- `<ai-workspace>`, git commit `6507aff^`: the training summary, `models/cm_*.json`, and the v34–v36 eval summaries. These files were deleted from the working tree in `6507aff` and recovered read-only from git history.
- `ai-engine/models/finetuned/v37_prod_ensemble/v37_eval_summary.json`
- `reports/model-comparison.md` and `reports/finetuning-report.md` in the same git history (v32 baseline and Full-13K numbers)
