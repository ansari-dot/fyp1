"""Deterministic CIE Lab dominant & secondary garment color extraction."""

from __future__ import annotations

import math
from typing import Mapping, Sequence

import numpy as np
from PIL import Image, ImageOps


def _srgb_to_lab_array(rgb: np.ndarray) -> np.ndarray:
    """Convert an array of sRGB values (..., 3) in [0, 255] to CIE Lab (..., 3)."""
    v = rgb.astype(np.float64) / 255.0
    lin = np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)

    r = lin[..., 0]
    g = lin[..., 1]
    b = lin[..., 2]

    x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047
    y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.00000
    z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883

    def _f(t: np.ndarray) -> np.ndarray:
        return np.where(t > 0.008856, np.cbrt(t), (7.787 * t) + (16.0 / 116.0))

    fx = _f(x)
    fy = _f(y)
    fz = _f(z)

    l_chan = (116.0 * fy) - 16.0
    a_chan = 500.0 * (fx - fy)
    b_chan = 200.0 * (fy - fz)
    return np.stack([l_chan, a_chan, b_chan], axis=-1)


def extract_dominant_colors(
    image: Image.Image,
    palette_rgb: Mapping[str, Sequence[int]] | None = None,
) -> list[str]:
    """Extract up to 2 dominant garment colors using multi-point border background filtering and center weighting."""
    if not palette_rgb:
        return []

    img = ImageOps.exif_transpose(image).convert("RGB").resize((64, 64), Image.Resampling.BILINEAR)
    arr = np.asarray(img, dtype=np.float64)
    h, w, _ = arr.shape

    # Sample top, left, and right 3px borders; only filter background when borders form a bright uniform studio backdrop
    border_mask = np.zeros((h, w), dtype=bool)
    border_mask[:3, :] = True
    border_mask[:, :3] = True
    border_mask[:, -3:] = True
    border_pixels = arr[border_mask][::4]
    border_labs = _srgb_to_lab_array(border_pixels) if len(border_pixels) > 0 else None

    use_border_filter = False
    bg_lab_med = None
    if border_labs is not None and len(border_labs) >= 8:
        bg_lab_med = np.median(border_labs, axis=0)
        bg_spread = float(np.median(np.linalg.norm(border_labs - bg_lab_med[None, :], axis=1)))
        if bg_spread < 12.0 and float(bg_lab_med[0]) > 65.0:
            use_border_filter = True

    palette_names = list(palette_rgb.keys())
    palette_arr = np.array([palette_rgb[name][:3] for name in palette_names], dtype=np.float64)
    palette_labs = _srgb_to_lab_array(palette_arr)

    # Center crop with Gaussian spatial weight toward center
    x0, x1 = math.floor(w * 0.22), math.ceil(w * 0.78)
    y0, y1 = math.floor(h * 0.22), math.ceil(h * 0.78)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
    spatial_w = np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (2.0 * (w * 0.24) ** 2))).reshape(-1)

    center_pixels = arr[y0:y1, x0:x1].reshape(-1, 3)
    center_labs = _srgb_to_lab_array(center_pixels)

    if use_border_filter and bg_lab_med is not None:
        b_dists = np.linalg.norm(center_labs - bg_lab_med[None, :], axis=1)
        keep = b_dists >= 15.0
        if int(np.sum(keep)) >= max(12, int(0.15 * len(keep))):
            center_labs = center_labs[keep]
            spatial_w = spatial_w[keep]

    total_w = float(np.sum(spatial_w))
    if total_w <= 0.0:
        return []

    dists = np.linalg.norm(center_labs[:, None, :] - palette_labs[None, :, :], axis=2)
    nearest_idx = np.argmin(dists, axis=1)

    scores: dict[str, float] = {}
    for idx, weight in zip(nearest_idx, spatial_w):
        name = palette_names[int(idx)]
        scores[name] = scores.get(name, 0.0) + float(weight)

    ranked = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    return [name for name, w_sum in ranked if (w_sum / total_w) >= 0.15][:2]
