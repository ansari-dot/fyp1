"""
ReWearX Attribute Taxonomy
==========================
Canonical source of truth for allowed clothing attributes and their standard names.

STRICT RULE: Contains ZERO hardcoded synonym lists, translation dictionaries, or keyword maps.
All semantic understanding is performed dynamically via transformer vector embeddings.
"""

from typing import Dict

ATTRIBUTE_TAXONOMY: Dict[str, Dict[str, str]] = {
    "COLOR": {
        "black": "black color",
        "white": "white color",
        "red": "red color",
        "blue": "blue color",
        "green": "green color",
        "yellow": "yellow color",
        "orange": "orange color",
        "pink": "pink color",
        "purple": "purple color",
        "brown": "brown color",
        "grey": "grey color",
        "beige": "beige color",
        "maroon": "maroon color",
        "navy": "navy color",
        "multicolor": "multicolor color",
        "other": "other color"
    },

    "SLEEVE_LENGTH": {
        "short": "short sleeve",
        "half": "half sleeve",
        "long": "long sleeve"
    },

    "PATTERN": {
        "plain": "plain pattern",
        "embroidered": "embroidered pattern",
        "floral": "floral pattern",
        "printed": "printed pattern",
        "checked": "checked pattern"
    },

    "OCCASION": {
        "party": "party occasion",
        "wedding": "wedding occasion",
        "sports": "sports occasion",
        "formal": "formal occasion",
        "casual": "casual occasion"
    },

    "SEASON": {
        "summer": "summer season",
        "winter": "winter season",
        "undefined": "all season"
    },

    "GENDER": {
        "male": "male gender",
        "female": "female gender",
        "unisex": "unisex gender"
    },

    "CONDITION": {
        "new": "new condition",
        "like_new": "like new condition",
        "good": "good condition",
        "fair": "fair condition"
    },

    "SIZE": {
        "XS": "extra small size XS",
        "S": "small size S",
        "M": "medium size M",
        "L": "large size L",
        "XL": "extra large size XL",
        "XXL": "double extra large size XXL"
    },

    "MAIN_CATEGORY": {
        "dresses": "dresses category",
        "shirts": "shirts category",
        "t-shirts": "t-shirts category",
        "jackets": "jackets category",
        "sweaters": "sweaters category",
        "hoodies": "hoodies category",
        "suits": "suits category",
        "cultural": "cultural category",
        "jeans": "jeans category",
        "shorts": "shorts category",
        "skirts": "skirts category",
        "pants": "pants category",
        "coats": "coats category",
        "activewear": "activewear category",
        "sleepwear": "sleepwear category",
        "swimwear": "swimwear category",
        "outerwear": "outerwear category",
        "tops": "tops category",
        "bottoms": "bottoms category",
        "shoes": "shoes category",
        "accessories": "accessories category"
    }
}
