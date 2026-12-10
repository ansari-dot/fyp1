# ReWearX AI Engine

Standalone production Flask REST API service for multi-task clothing classification and attribute extraction.

- **Backbone**: `openai/clip-vit-base-patch32` (512-d L2-normalized image embeddings)
- **Model Version**: `ds-20261203-v32-clip-multitask-v2`
- **Product Types**: 35 classes (`best_checkpoint.json`)
- **Attributes**: `gender`, `department`, `color` (+ deterministic CIE Lab pixel extraction), `pattern`, `style`, `fit`, `occasion`, `sleeve_type`, `neckline`, `length`, `piece_count`

Model checkpoints and learned attribute-head weights are intentionally excluded from this repository. Provision approved model artifacts locally before running inference. Dataset files, generated caches, and machine-specific MCP configuration are also excluded.

## Run Production Server

```powershell
cd ai-engine
python wsgi.py
```

The server listens on `http://0.0.0.0:8090` by default (configurable via environment variables in `.env.example`).

## REST API Endpoints

### `GET /v1/health`
Returns server status, model version, checkpoint SHA-256, device, and trained attributes.

### `GET /v1/metadata`
Returns supported `product_type` classes, `type_to_category` mapping, attribute classes, and confidence thresholds.

### `POST /v1/predict`
Predicts `product_type`, `canonical_category`, `top3`, and all 11 `attributes` for a single image.
It first performs CLIP-based clothing detection and image-quality review. Rejected or unclear images return
unknown attributes and no garment alternatives. The response includes `image_id`, detection metadata,
taxonomic validation, and `top_k` rankings derived from the real product-head logits.

Accepted formats:
1. `multipart/form-data` with field `image` (or `file`)
2. `application/json` with `{ "image_base64": "..." }` (raw base64 or `data:image/...;base64,...`)
3. Raw binary body with `Content-Type: image/jpeg`, `image/png`, or `image/webp`

#### Website `fetch` Example (FormData)
```javascript
const formData = new FormData();
formData.append('image', fileInput.files[0]);

const res = await fetch('http://localhost:8090/v1/predict', {
  method: 'POST',
  body: formData,
});
const prediction = await res.json();
```

### `POST /v1/predict/batch`
Predicts up to 10 images in one request (`multipart/form-data` with `images` or `application/json` with `{ "images": ["<base64>", ...] }`).

## Read-Only Dataset Audit

From the workspace root, run:

```powershell
python ai-engine\training\audit_dataset_versions.py
```

The auditor hashes referenced files and reports per-version class/split counts, missing or unsafe paths, SHA-256 duplicates and mismatches, cross-split overlaps, near-duplicate candidates, and source-clearance status. It does not modify dataset files or checkpoints. By default it creates new files under `ai-engine\reports` and refuses to overwrite an existing report; choose new `--json-out` and `--markdown-out` paths for subsequent runs.

## Training

`training\train_finetune.py` trains only with rows whose source clearance is explicitly recorded for commercial training and whose labels are human-verified. It validates split separation and file hashes, uses only local pretrained model files, creates a new experiment directory, and supports `--resume` from its own `last_checkpoint.pt`. Validation metrics include per-class and per-attribute metrics, confusion matrices, and calibration error. The `scraped_test` split is never used during training; use a separately controlled final evaluation after model selection.

No training should be attempted until the source-clearance register contains documentary approval and the review workflow has marked eligible data as `human_verified`.
