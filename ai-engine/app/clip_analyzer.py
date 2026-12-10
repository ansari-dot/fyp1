"""CLIP zero-shot OOD non-clothing detector, hybrid product scorer, and paired-contrast visual feature analyzer."""

from __future__ import annotations

from typing import Any

import numpy as np
import torch
from transformers import CLIPModel, CLIPProcessor

CLOTHING_PROMPTS = [
    "a photo of clothing, garment, shirt, pants, dress, jacket, or apparel",
    "a fashion outfit worn by a person or laid flat on a background",
    "a piece of wearable textile or leather clothing for sale",
]

NON_CLOTHING_LABELS: dict[str, str] = {
    "laptop_computer": "a photo of a laptop, notebook computer, or keyboard screen",
    "smartphone_or_tablet": "a photo of a smartphone, mobile phone, or tablet device",
    "electronics_or_appliance": "a photo of electronics, camera, headphones, TV, or home appliance",
    "furniture_or_interior": "a photo of furniture, chair, table, sofa, bed, or empty room",
    "vehicle_or_car": "a photo of a car, motorcycle, bicycle, or vehicle",
    "food_or_drink": "a photo of food, meal, fruit, coffee, or beverage",
    "animal_or_pet": "a photo of a dog, cat, bird, or animal",
    "landscape_or_building": "a photo of nature, mountains, beach, sky, street, or building",
    "document_or_screenshot": "a screenshot, document, text page, size chart, or logo graphic",
    "footwear_or_bag_only": "a close-up photo of only shoes, sneakers, handbag, or wristwatch without clothing",
}

PRODUCT_TYPE_PROMPTS: dict[str, list[str]] = {
    "abaya": [
        "a full-length modest Islamic abaya robe dress with long sleeves worn on a person",
        "a modest women's long-sleeved abaya coat or kaftan robe worn full body",
    ],
    "anarkali": [
        "a flared floor-length Indian anarkali gown or kalidar peshwas ethnic dress worn by a woman",
        "an ornate flared long-skirted peshwas traditional frock suit",
    ],
    "blazer": ["a photo of a tailored suit blazer jacket with notched lapels"],
    "blouse": ["a photo of a women's blouse or fitted short saree choli blouse top"],
    "cardigan": ["a photo of a knitted button-up open-front cardigan sweater"],
    "cargo_pants": ["a photo of cargo pants or cargo trousers with side utility flap pockets on the legs"],
    "casual_shirt": ["a photo of a casual button-down collared woven shirt"],
    "co_ord_set": ["a photo of a matching two-piece contemporary co-ord top and trouser outfit set"],
    "coat": ["a photo of a long tailored winter overcoat or belted trench coat"],
    "dupatta": [
        "a standalone folded, rolled, hanging, or mannequin-draped South Asian dupatta scarf, chunni, or shawl without a full outfit",
        "a close-up or vertical hanging photo of a single rectangular dupatta scarf with embroidered border or tassels",
        "a patterned cotton, silk, or chiffon dupatta draped on a white display mannequin without a pleated saree skirt",
    ],
    "formal_pants": ["a photo of tailored formal dress pants or office slacks"],
    "formal_shirt": ["a photo of a crisp formal office dress shirt"],
    "hoodie": ["a photo of a hooded fleece sweatshirt, zip-up athleisure hoodie, or pullover hoodie with a hood"],
    "jacket": ["a photo of a structured outerwear jacket, leather biker jacket, bomber, puffer, or denim trucker jacket"],
    "jeans": ["a photo of classic five-pocket denim jeans"],
    "joggers": ["a photo of elastic-cuff fleece joggers or sweatpants"],
    "kurta": ["a traditional straight-cut South Asian long kurta tunic worn by a man or woman"],
    "kurti": ["a women's short or mid-length printed or embroidered kurti top"],
    "leggings": ["a photo of tight stretch athletic leggings or yoga tights"],
    "lehenga": ["a photo of a flared traditional bridal lehenga skirt worn at the waist"],
    "lehenga_choli": ["a lehenga choli two-piece traditional outfit with fitted blouse and flared bridal skirt"],
    "midi_dress": ["a photo of a mid-calf midi dress"],
    "mini_dress": ["a photo of a short mini dress above the knee"],
    "other_traditional": ["a photo of traditional South Asian ethnic wear, sherwani, or straight embroidered suit"],
    "polo_shirt": ["a photo of a collared polo knit shirt with button placket"],
    "saree": [
        "a full-length draped Indian or Pakistani saree worn by a woman with a fitted short saree blouse and pleated lower skirt",
        "a traditional silk or chiffon saree worn wrapped around the waist with a pleated skirt and shoulder pallu",
    ],
    "shalwar_kameez": [
        "a traditional Pakistani or Indian shalwar kameez suit with long shirt kameez, trousers, and dupatta worn by a model",
        "a two-piece or three-piece stitched kurta kameez trouser outfit worn full body",
    ],
    "shorts": ["a photo of knee-length or short casual shorts"],
    "skirt": ["a photo of a pleated or fitted skirt"],
    "sweater": ["a photo of a knitted pullover crewneck sweater or jumper"],
    "sweatshirt": ["a photo of a crewneck fleece pullover sweatshirt without a hood"],
    "t_shirt": ["a photo of a short-sleeve or oversized t-shirt tee"],
    "traditional_waistcoat": ["a photo of a sleeveless ethnic waistcoat or Nehru jacket vest"],
    "trousers": ["a photo of tailored straight trousers or wide-leg pants clearly showcasing the trousers"],
    "tunic": ["a photo of a loose long tunic top"],
    "wedding_dress": ["a photo of a bridal wedding gown or white/champagne bridal dress"],
}

MATERIAL_TEMPLATES: dict[str, list[str]] = {
    "leather": [
        "a genuine leather jacket or leather garment with smooth or pebbled leather grain",
        "shiny or matte real leather apparel",
    ],
    "faux_leather": [
        "a matte synthetic faux leather or vegan PU leather garment",
        "pleather clothing",
    ],
    "denim": [
        "woven blue, black, or washed denim jeans or denim jacket",
        "sturdy cotton denim twill fabric clothing",
    ],
    "cotton_twill": [
        "matte woven cotton, chino twill, or canvas clothing",
        "everyday cotton fabric apparel",
    ],
    "suit_wool_blend": [
        "tailored suiting wool-blend fabric blazer or formal dress trousers",
        "smooth structured formal suiting cloth",
    ],
    "knit_wool": [
        "ribbed or cable-knit wool sweater or knitted yarn garment",
        "knitted woollen clothing",
    ],
    "fleece": [
        "soft brushed cotton fleece hoodie, sweatshirt, or sweatpants",
        "casual jersey knit sweatshirt fabric",
    ],
    "silk_satin": [
        "lustrous glossy silk or satin dress, blouse, or saree",
        "smooth shiny satin weave fabric",
    ],
    "linen": [
        "breathable slub-textured natural linen shirt or summer trousers",
        "lightweight woven flax linen clothing",
    ],
    "chiffon_sheer": [
        "lightweight translucent chiffon, georgette, or organza ethnic wear",
        "flowing sheer embroidered fabric",
    ],
    "velvet": [
        "rich plush velvet evening garment",
        "soft piled velvet fabric clothing",
    ],
    "nylon_polyester": [
        "smooth synthetic nylon or technical polyester windbreaker or sportswear",
        "water-resistant athletic nylon shell fabric",
    ],
    "corduroy": [
        "ribbed textured cotton corduroy jacket, shirt, or trousers",
        "wide or fine wale corduroy fabric apparel",
    ],
}

SUBTYPE_PROMPTS: dict[str, str] = {
    "leather_biker_jacket": "a leather biker or moto jacket with asymmetrical or front zipper",
    "leather_jacket": "a classic leather jacket",
    "bomber_jacket": "a bomber jacket with ribbed collar and cuffs",
    "denim_jacket": "a denim trucker jacket",
    "puffer_jacket": "a quilted padded puffer jacket",
    "tailored_blazer": "a tailored formal blazer with notched lapels",
    "trench_or_overcoat": "a long wool overcoat or belted trench coat",
    "cargo_pants": "cargo pants with utility flap pockets on the legs",
    "denim_jeans": "classic five-pocket denim jeans",
    "chino_or_casual_trousers": "clean flat-front chinos or casual trousers",
    "formal_dress_pants": "tailored formal trousers or suit pants",
    "fleece_joggers": "elastic-waist sweatpants or joggers",
    "graphic_or_plain_tshirt": "a short-sleeve crewneck or oversized t-shirt",
    "polo_shirt": "a collared polo shirt with placket buttons",
    "button_down_shirt": "a collared button-down woven shirt",
    "hooded_sweatshirt": "a pullover or zip hoodie with a hood",
    "knit_sweater_or_cardigan": "a knit pullover sweater or cardigan",
    "mini_or_midi_dress": "a casual or party mini or midi dress",
    "kurta_or_kurti": "a South Asian kurta or kurti tunic",
    "dupatta_or_shawl": "a standalone folded, hanging, or draped dupatta scarf or shawl textile",
    "shalwar_kameez_suit": "a traditional shalwar kameez outfit",
    "saree_or_lehenga": "a draped saree or flared lehenga ensemble",
    "abaya_or_modest_robe": "a full-length modest abaya robe",
}

UPPER_CLOSURE_PROMPTS: dict[str, str] = {
    "zipper": "an outerwear jacket or hoodie with a visible front zipper",
    "button_front": "a shirt, blazer, or cardigan fastened with front buttons",
    "pullover": "a closed pullover sweater, t-shirt, or kurti with no front opening",
    "open_front": "an unbuttoned open-front blazer, coat, or cardigan",
    "wrap_or_tie": "a wrap garment tied at the waist",
}

BOTTOMS_CLOSURE_PROMPTS: dict[str, str] = {
    "button_and_zip_fly": "jeans or casual pants with a buttoned waistband and zip fly",
    "elastic_or_drawstring_waist": "joggers or pants with an elastic or drawstring waistband",
    "clean_tailored_waistband": "tailored formal dress trousers with a flat structured waistband",
}

COLLAR_PROMPTS: dict[str, str] = {
    "lapel_collar": "a jacket, blazer, or coat with notched or peaked lapels",
    "stand_or_band_collar": "a garment with a stand-up mandarin or biker snap collar",
    "shirt_collar": "a garment with a classic pointed shirt collar",
    "hooded": "a garment with an attached hood",
    "crew_round_neck": "a garment with a round crew neckline",
    "v_neck": "a garment with a V-shaped neckline",
    "turtleneck_mock": "a garment with a high turtleneck or mock neck",
    "square_or_sweetheart": "a garment with a square or sweetheart neckline",
}

# Paired (positive, negative) contrast prompts to suppress false positive detail tags
DETAIL_CONTRASTS: dict[str, tuple[str, str, str]] = {
    "cargo_pockets": (
        "pants with large bellowed side cargo utility pockets on the thighs or knees",
        "smooth tailored pants or trousers with flat legs and no side cargo pockets",
        "bottoms_only",
    ),
    "zipper_hardware": (
        "a jacket or garment featuring prominent metallic zippers and zip pockets",
        "a clean tailored garment with buttons or smooth fabric and no zippers",
        "upper_only",
    ),
    "flap_or_chest_pockets": (
        "a garment with visible front flap pockets or chest patch pockets",
        "a minimalist smooth-front garment with no chest or flap pockets",
        "all",
    ),
    "metallic_buttons_or_snaps": (
        "a garment with prominent shiny metal buttons or snap studs",
        "a garment with hidden closures or plain fabric with no metal snaps",
        "upper_only",
    ),
    "embroidery": (
        "clothing decorated with intricate stitched thread embroidery",
        "plain unembroidered clothing with no embroidery",
        "all",
    ),
    "floral_print": (
        "clothing covered in colorful floral flower print",
        "solid or geometric clothing with no flowers",
        "all",
    ),
    "stripes": (
        "clothing featuring crisp vertical or horizontal stripes",
        "solid unstriped clothing with no stripes",
        "all",
    ),
    "plaid_check": (
        "clothing with a checkered plaid or tartan grid pattern",
        "solid uncheckered clothing with no plaid",
        "all",
    ),
    "ribbed_cuffs_or_hem": (
        "a jacket, hoodie, or sweater with ribbed elastic knit cuffs and hem",
        "a garment with plain straight hem and no ribbed cuffs",
        "upper_only",
    ),
    "distressed_wash": (
        "ripped, distressed, or heavily faded vintage-wash denim",
        "clean crisp solid fabric with no rips or distressing",
        "all",
    ),
    "hood": (
        "a hoodie or parka jacket with an attached hood",
        "a collarless or collared garment with no hood",
        "upper_only",
    ),
    "belt_or_tie": (
        "a coat, dress, or trousers with a prominent waist belt or drawstring tie",
        "an unbelted garment with no waist belt or drawstring",
        "all",
    ),
}

STYLE_VIBE_PROMPTS: dict[str, str] = {
    "edgy_biker": "edgy biker or moto leather fashion style",
    "streetwear_urban": "modern urban streetwear fashion style",
    "casual_everyday": "relaxed everyday casual wear",
    "smart_casual": "polished smart casual outfit",
    "formal_office": "formal business or office wear",
    "athletic_sport": "athletic sportswear or gym activewear",
    "ethnic_traditional": "South Asian traditional ethnic wear",
    "festive_bridal": "festive wedding or bridal party wear",
}


class ClipZeroShotAnalyzer:
    """Caches normalized CLIP text embeddings once at startup for fast CPU inference."""

    def __init__(self, model: CLIPModel, processor: CLIPProcessor, device: str, palette_colors: list[str]) -> None:
        self._model = model
        self._processor = processor
        self._device = device
        self.logit_scale = float(model.logit_scale.exp().item())

        self._cloth_emb = self._encode_texts(CLOTHING_PROMPTS)
        self._non_cloth_keys = list(NON_CLOTHING_LABELS.keys())
        self._non_cloth_emb = self._encode_texts(list(NON_CLOTHING_LABELS.values()))

        self._pt_keys = list(PRODUCT_TYPE_PROMPTS.keys())
        self._pt_emb = self._encode_template_dict(PRODUCT_TYPE_PROMPTS)

        self._material_keys = list(MATERIAL_TEMPLATES.keys())
        self._material_emb = self._encode_template_dict(MATERIAL_TEMPLATES)

        self._subtype_keys = list(SUBTYPE_PROMPTS.keys())
        self._subtype_emb = self._encode_texts(list(SUBTYPE_PROMPTS.values()))

        self._upper_cls_keys = list(UPPER_CLOSURE_PROMPTS.keys())
        self._upper_cls_emb = self._encode_texts(list(UPPER_CLOSURE_PROMPTS.values()))
        self._bot_cls_keys = list(BOTTOMS_CLOSURE_PROMPTS.keys())
        self._bot_cls_emb = self._encode_texts(list(BOTTOMS_CLOSURE_PROMPTS.values()))

        self._collar_keys = list(COLLAR_PROMPTS.keys())
        self._collar_emb = self._encode_texts(list(COLLAR_PROMPTS.values()))

        self._detail_keys = list(DETAIL_CONTRASTS.keys())
        self._detail_scopes = [DETAIL_CONTRASTS[k][2] for k in self._detail_keys]
        self._detail_pos_emb = self._encode_texts([DETAIL_CONTRASTS[k][0] for k in self._detail_keys])
        self._detail_neg_emb = self._encode_texts([DETAIL_CONTRASTS[k][1] for k in self._detail_keys])

        self._style_keys = list(STYLE_VIBE_PROMPTS.keys())
        self._style_emb = self._encode_texts(list(STYLE_VIBE_PROMPTS.values()))

        self._attr_zs_prompts: dict[str, tuple[list[str], np.ndarray]] = {
            "pattern": (
                ["checked", "embroidered", "floral", "printed", "solid", "striped"],
                self._encode_texts([
                    "checked plaid gingham clothing",
                    "thread embroidered clothing",
                    "floral flower printed clothing",
                    "graphic printed patterned clothing",
                    "plain solid unpatterned clothing",
                    "striped clothing",
                ]),
            ),
            "style": (
                ["bridal", "casual", "festive", "formal"],
                self._encode_texts([
                    "ornate bridal wedding dress",
                    "casual everyday relaxed streetwear",
                    "festive party celebration ethnic wear",
                    "formal office tailored suit or dress",
                ]),
            ),
        }

        self._color_keys = list(palette_colors)
        _color_extras = {
            "olive": [
                "dark olive green, army green, sage olive, or khaki-green garment",
                "olive drab colored clothing",
            ],
            "black": [
                "jet black dark black clothing garment",
                "solid black fabric apparel",
            ],
            "gold": [
                "metallic gold champagne gold embellished garment",
                "gold colored clothing",
            ],
            "silver": [
                "metallic silver shimmering silver-grey garment",
                "silver colored clothing",
            ],
        }
        color_templates = {
            c: _color_extras.get(
                c,
                [
                    f"a photo of a {c} colored garment",
                    f"clothing in {c} shade",
                ],
            )
            for c in self._color_keys
        }
        self._color_emb = self._encode_template_dict(color_templates)

    def _encode_texts(self, prompts: list[str]) -> np.ndarray:
        inp = self._processor(text=prompts, return_tensors="pt", padding=True, truncation=True)
        inp = {k: v.to(self._device) for k, v in inp.items()}
        with torch.inference_mode():
            tf = self._model.get_text_features(**inp)
            if not isinstance(tf, torch.Tensor):
                pooler = getattr(tf, "pooler_output", None)
                tf = pooler if pooler is not None else tf[0]
            tf = tf / tf.norm(dim=-1, keepdim=True)
        return tf.detach().cpu().numpy().astype(np.float32)

    def _encode_template_dict(self, templates: dict[str, list[str]]) -> np.ndarray:
        averaged = []
        for prompts in templates.values():
            embs = self._encode_texts(prompts)
            mean_e = embs.mean(axis=0)
            mean_e = mean_e / (np.linalg.norm(mean_e) or 1.0)
            averaged.append(mean_e.astype(np.float32))
        return np.vstack(averaged)

    def _softmax_scores(self, emb: np.ndarray, text_emb: np.ndarray) -> np.ndarray:
        logits = (emb @ text_emb.T) * self.logit_scale
        logits = logits - np.max(logits)
        exp_l = np.exp(logits)
        return exp_l / np.sum(exp_l)

    def check_is_clothing(self, emb: np.ndarray) -> dict[str, Any]:
        """Distinguish clothing items from laptops, electronics, furniture, charts, etc."""
        c_sim = float(np.max(emb @ self._cloth_emb.T))
        nc_sims = emb @ self._non_cloth_emb.T
        best_nc_idx = int(np.argmax(nc_sims))
        nc_sim = float(nc_sims[best_nc_idx])
        margin = c_sim - nc_sim
        return {
            "is_clothing": margin >= 0.0,
            "clothing_margin": round(margin, 4),
            "clothing_similarity": round(c_sim, 4),
            "top_non_clothing_label": self._non_cloth_keys[best_nc_idx],
            "non_clothing_similarity": round(nc_sim, 4),
        }

    def zero_shot_probs_for_attribute(
        self, emb: np.ndarray, attr: str, target_classes: list[str], temp: float | None = None
    ) -> np.ndarray | None:
        if attr not in self._attr_zs_prompts:
            return None
        keys, t_emb = self._attr_zs_prompts[attr]
        scale = float(temp) if temp is not None else self.logit_scale
        raw_sims = (emb @ t_emb.T) * scale
        logits = np.full(len(target_classes), -20.0, dtype=np.float64)
        for pos, cname in enumerate(target_classes):
            if cname in keys:
                logits[pos] = float(raw_sims[keys.index(cname)])
        logits -= np.max(logits)
        exp_l = np.exp(logits)
        return (exp_l / np.sum(exp_l)).astype(np.float64)

    def zero_shot_probs_for_classes(
        self, emb: np.ndarray, target_classes: list[str], temp: float | None = None
    ) -> np.ndarray:
        """Compute CLIP zero-shot probabilities aligned to the trained MLP class ordering."""
        indices = [self._pt_keys.index(c) if c in self._pt_keys else -1 for c in target_classes]
        logits = np.full(len(target_classes), -20.0, dtype=np.float64)
        scale = float(temp) if temp is not None else self.logit_scale
        raw_sims = (emb @ self._pt_emb.T) * scale
        for pos, src_idx in enumerate(indices):
            if src_idx >= 0:
                logits[pos] = float(raw_sims[src_idx])
        logits -= np.max(logits)
        exp_l = np.exp(logits)
        return (exp_l / np.sum(exp_l)).astype(np.float64)

    def analyze_visual_features(
        self,
        emb: np.ndarray,
        product_type: str,
        canonical_category: str | None,
        gender_val: str,
        pixel_colors: list[str],
        emb_center: np.ndarray | None = None,
        emb_upper: np.ndarray | None = None,
    ) -> dict[str, Any]:
        """Extract rich material, subtype, closure, collar, extended color, paired-contrast details, and summary."""
        def _blend(a: np.ndarray, b: np.ndarray | None, wb: float) -> np.ndarray:
            if b is None or wb <= 0.0:
                return a
            v = (1.0 - wb) * a + wb * b
            n = float(np.linalg.norm(v)) or 1.0
            return (v / n).astype(np.float32)

        emb_tex = _blend(emb, emb_center, 0.55)
        emb_top = _blend(emb, emb_upper, 0.60)

        mat_p = self._softmax_scores(emb_tex, self._material_emb)
        mat_idx = int(np.argmax(mat_p))

        sub_p = self._softmax_scores(emb, self._subtype_emb)
        sub_idx = int(np.argmax(sub_p))

        material_val = self._material_keys[mat_idx]
        subtype_val = self._subtype_keys[sub_idx]

        bottoms_subtypes = {
            "cargo_pants",
            "denim_jeans",
            "chino_or_casual_trousers",
            "formal_dress_pants",
            "fleece_joggers",
        }
        is_bottoms = canonical_category == "bottoms" or (
            canonical_category is None and subtype_val in bottoms_subtypes
        )

        if is_bottoms:
            cls_p = self._softmax_scores(emb_tex, self._bot_cls_emb)
            cls_idx = int(np.argmax(cls_p))
            closure_val = self._bot_cls_keys[cls_idx]
            closure_conf = round(float(cls_p[cls_idx]), 4)
            collar_info: dict[str, Any] = {"value": "not_applicable", "confidence": 0.0, "applicable": False}
        elif product_type == "dupatta":
            closure_val = "not_applicable"
            closure_conf = 0.0
            collar_info = {"value": "not_applicable", "confidence": 0.0, "applicable": False}
        else:
            cls_p = self._softmax_scores(emb_top, self._upper_cls_emb)
            cls_idx = int(np.argmax(cls_p))
            closure_val = self._upper_cls_keys[cls_idx]
            closure_conf = round(float(cls_p[cls_idx]), 4)
            clr_p = self._softmax_scores(emb_top, self._collar_emb)
            clr_idx = int(np.argmax(clr_p))
            collar_info = {
                "value": self._collar_keys[clr_idx],
                "confidence": round(float(clr_p[clr_idx]), 4),
                "applicable": True,
            }

        col_p = self._softmax_scores(emb_tex, self._color_emb)
        col_order = np.argsort(-col_p)
        top_colors = [
            {"color": self._color_keys[int(i)], "confidence": round(float(col_p[int(i)]), 4)}
            for i in col_order[:3]
        ]

        sty_p = self._softmax_scores(emb, self._style_emb)
        sty_order = np.argsort(-sty_p)
        top_styles = [
            {"style": self._style_keys[int(i)], "confidence": round(float(sty_p[int(i)]), 4)}
            for i in sty_order[:2]
        ]

        # Paired positive vs negative contrast scoring prevents false positive detail tags
        if product_type == "dupatta":
            # Dupattas are standalone drapes/scarves rather than tailored upper garments
            detail_scopes_skip = {"hood", "ribbed_cuffs_or_hem", "zipper_hardware", "flap_or_chest_pockets", "metallic_buttons_or_snaps"}
        else:
            detail_scopes_skip = set()

        pos_sims = emb_tex @ self._detail_pos_emb.T
        neg_sims = emb_tex @ self._detail_neg_emb.T
        detected_details: list[dict[str, Any]] = []
        for idx, name in enumerate(self._detail_keys):
            scope = self._detail_scopes[idx]
            if name in detail_scopes_skip:
                continue
            if is_bottoms and scope == "upper_only":
                continue
            if not is_bottoms and scope == "bottoms_only":
                continue
            margin = float(pos_sims[idx] - neg_sims[idx])
            if margin > 0.025:
                detected_details.append({"detail": name, "score": round(margin, 4)})
        detected_details.sort(key=lambda d: d["score"], reverse=True)

        best_color = top_colors[0]["color"]
        if pixel_colors and pixel_colors[0] in self._color_keys and top_colors[0]["confidence"] < 0.35:
            best_color = pixel_colors[0]

        g_prefix = f"{gender_val.capitalize()}'s " if gender_val in ("men", "women") else ""
        detail_txt = ", ".join(d["detail"] for d in detected_details[:3])
        parts = [f"{material_val} {product_type if product_type != 'unknown' else subtype_val}".replace("_", " ")]
        if (not is_bottoms) and collar_info["applicable"]:
            parts.append(collar_info["value"].replace("_", " "))
        if product_type != "dupatta" and closure_val != "not_applicable":
            parts.append(closure_val.replace("_", " "))
        if detail_txt:
            parts.append(detail_txt.replace("_", " "))
        extra_str = f" ({', '.join(parts[1:])})" if len(parts) > 1 else ""
        summary = f"{g_prefix}{best_color} {parts[0]}{extra_str}".strip()

        return {
            "garment_summary": summary,
            "subtype": {"value": subtype_val, "confidence": round(float(sub_p[sub_idx]), 4)},
            "material": {"value": material_val, "confidence": round(float(mat_p[mat_idx]), 4)},
            "color_detected": best_color,
            "color_top3": top_colors,
            "closure": {"value": closure_val, "confidence": closure_conf, "applicable": closure_val != "not_applicable"},
            "collar_or_neckline": collar_info,
            "detected_details": detected_details[:5],
            "style_vibes": top_styles,
        }
