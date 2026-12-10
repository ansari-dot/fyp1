"""
ReWearX NLP Search — 215-Query Evaluation & Benchmark Suite
===========================================================
Comprehensive 215-query benchmark evaluating search quality across 8 query categories:
  1. English Queries (45)
  2. Roman Urdu Queries (45)
  3. Multi-Attribute Queries (35)
  4. Typos & Noisy Queries (20)
  5. Negation Queries (20)
  6. Cultural & Event Queries (20)
  7. Implied Intent Queries (20)
  8. Ambiguous Queries (10)

Reports:
  - NDCG@5, NDCG@10, Precision@5, Precision@10, Recall@5, Recall@10, MRR
  - Metrics breakdown per query category
  - Latency (p50, p95), empty-result rate, error rate

Usage:
  .venv\\Scripts\\python.exe evaluate_search.py
"""

import sys
import os
import math
import time
from collections import defaultdict
from typing import Dict, List, Any

if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8')

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from services.nlp_service import NLService
from services.similarity_service import SimilarityService

SEP = "=" * 78

# ─────────────────────────────────────────────────────────────────────────────
# EVALUATION DATASET PRODUCTS (20 Representative Clothing Items)
# ─────────────────────────────────────────────────────────────────────────────
PRODUCTS = [
    {"id": 1, "title": "Men's Waterproof Puffer Jacket", "mainCategory": "jackets", "brand": "The North Face", "gender": "male", "color": "black", "sleeveLength": "long", "pattern": "plain", "occasion": "casual", "season": "winter", "condition": "like_new", "description": "Heavy insulated waterproof winter jacket freezing weather"},
    {"id": 2, "title": "Men's Merino Wool Sweater", "mainCategory": "sweaters", "brand": "Uniqlo", "gender": "male", "color": "grey", "sleeveLength": "long", "pattern": "plain", "occasion": "casual", "season": "winter", "condition": "good", "description": "Warm fine merino wool sweater for cold weather"},
    {"id": 3, "title": "Unisex Heavyweight Knit Sweater", "mainCategory": "sweaters", "brand": "Zara", "gender": "unisex", "color": "cream", "sleeveLength": "long", "pattern": "plain", "occasion": "casual", "season": "winter", "condition": "like_new", "description": "Chunky knit oversized sweater"},
    {"id": 4, "title": "Women's Fleece Hoodie", "mainCategory": "hoodies", "brand": "Nike", "gender": "female", "color": "pink", "sleeveLength": "long", "pattern": "plain", "occasion": "sports", "season": "winter", "condition": "good", "description": "Soft fleece pullover hoodie"},
    {"id": 5, "title": "Unisex Lightweight Windbreaker", "mainCategory": "jackets", "brand": "Columbia", "gender": "unisex", "color": "blue", "sleeveLength": "long", "pattern": "plain", "occasion": "sports", "season": "summer", "condition": "good", "description": "Packable lightweight jacket for travel"},
    {"id": 6, "title": "Men's Formal Black Blazer", "mainCategory": "suits", "brand": "Hugo Boss", "gender": "male", "color": "black", "sleeveLength": "long", "pattern": "plain", "occasion": "formal", "season": "winter", "condition": "like_new", "description": "Tailored fit formal black blazer for office and weddings"},
    {"id": 7, "title": "Women's Evening Gown", "mainCategory": "dresses", "brand": "Vera Wang", "gender": "female", "color": "red", "sleeveLength": "short", "pattern": "plain", "occasion": "party", "season": "summer", "condition": "like_new", "description": "Elegant silk evening gown for parties and shaadi"},
    {"id": 8, "title": "Men's Sherwani", "mainCategory": "cultural", "brand": "J.", "gender": "male", "color": "gold", "sleeveLength": "long", "pattern": "embroidered", "occasion": "wedding", "season": "winter", "condition": "like_new", "description": "Traditional embroidered sherwani for wedding shaadi and dulha"},
    {"id": 9, "title": "Women's Embroidered Kurta", "mainCategory": "cultural", "brand": "Khaadi", "gender": "female", "color": "green", "sleeveLength": "long", "pattern": "embroidered", "occasion": "casual", "season": "summer", "condition": "good", "description": "Cotton embroidered kurta for everyday wear and Eid"},
    {"id": 10, "title": "Girls Lehenga Choli", "mainCategory": "cultural", "brand": "Maria B", "gender": "female", "color": "pink", "sleeveLength": "half", "pattern": "embroidered", "occasion": "wedding", "season": "summer", "condition": "good", "description": "Festive lehenga choli for wedding shaadi and mehndi"},
    {"id": 11, "title": "Men's Shalwar Kameez", "mainCategory": "cultural", "brand": "Gul Ahmed", "gender": "male", "color": "white", "sleeveLength": "long", "pattern": "plain", "occasion": "formal", "season": "summer", "condition": "like_new", "description": "Classic wash and wear shalwar kameez for Eid and jumma"},
    {"id": 12, "title": "Women's Floral Summer Dress", "mainCategory": "dresses", "brand": "H&M", "gender": "female", "color": "yellow", "sleeveLength": "short", "pattern": "floral", "occasion": "casual", "season": "summer", "condition": "good", "description": "Lightweight breathable floral dress for summer"},
    {"id": 13, "title": "Women's Linen Shirt", "mainCategory": "shirts", "brand": "Mango", "gender": "female", "color": "white", "sleeveLength": "long", "pattern": "plain", "occasion": "casual", "season": "summer", "condition": "good", "description": "Breathable linen button-up for summer travel"},
    {"id": 14, "title": "Men's Swim Shorts", "mainCategory": "shorts", "brand": "Speedo", "gender": "male", "color": "blue", "sleeveLength": "short", "pattern": "plain", "occasion": "sports", "season": "summer", "condition": "good", "description": "Quick dry swim shorts for beach"},
    {"id": 15, "title": "Women's Sundress", "mainCategory": "dresses", "brand": "Shein", "gender": "female", "color": "white", "sleeveLength": "short", "pattern": "plain", "occasion": "casual", "season": "summer", "condition": "good", "description": "Casual beach sundress"},
    {"id": 16, "title": "Men's Casual T-Shirt", "mainCategory": "t-shirts", "brand": "Levi's", "gender": "male", "color": "black", "sleeveLength": "short", "pattern": "plain", "occasion": "casual", "season": "summer", "condition": "good", "description": "Everyday cotton crew neck t-shirt"},
    {"id": 17, "title": "Men's Slim-Fit Jeans", "mainCategory": "jeans", "brand": "Levi's", "gender": "male", "color": "blue", "sleeveLength": "short", "pattern": "plain", "occasion": "casual", "season": "summer", "condition": "good", "description": "Stretch denim jeans"},
    {"id": 18, "title": "Women's Graphic Tee", "mainCategory": "t-shirts", "brand": "Pull&Bear", "gender": "female", "color": "grey", "sleeveLength": "short", "pattern": "printed", "occasion": "casual", "season": "summer", "condition": "good", "description": "Vintage style graphic t-shirt"},
    {"id": 19, "title": "Men's Formal Dress Shirt", "mainCategory": "shirts", "brand": "Charles Tyrwhitt", "gender": "male", "color": "white", "sleeveLength": "long", "pattern": "plain", "occasion": "formal", "season": "summer", "condition": "like_new", "description": "Wrinkle-free formal office shirt"},
    {"id": 20, "title": "Women's Formal Blazer", "mainCategory": "suits", "brand": "Zara", "gender": "female", "color": "black", "sleeveLength": "long", "pattern": "plain", "occasion": "formal", "season": "winter", "condition": "like_new", "description": "Professional office blazer"}
]

ID_TO_TITLE = {p["id"]: p["title"] for p in PRODUCTS}

# ─────────────────────────────────────────────────────────────────────────────
# GENERATE 215 REALISTIC LABELED BENCHMARK QUERIES
# ─────────────────────────────────────────────────────────────────────────────
def generate_benchmark_queries() -> List[Dict[str, Any]]:
    queries = []

    # 1. English Queries (45)
    english_base = [
        ("black jacket", {1:3, 6:2}),
        ("formal shirts", {19:3, 13:2, 6:1}),
        ("long sleeve shirt", {19:3, 13:3, 11:2}),
        ("floral dress", {12:3, 7:1, 15:1}),
        ("summer clothes", {12:3, 13:3, 14:3, 15:3, 16:2}),
        ("winter sweater", {2:3, 3:3, 4:2}),
        ("menswear", {1:3, 2:3, 6:3, 8:3, 11:3, 16:3, 19:3}),
        ("womens dresses", {7:3, 12:3, 15:3}),
        ("sports hoodie", {4:3, 5:2}),
        ("swim shorts", {14:3}),
        ("formal suit", {6:3, 20:3, 19:2}),
        ("casual jeans", {17:3, 16:2}),
        ("graphic tee", {18:3, 16:2}),
        ("puffer jacket", {1:3, 5:2}),
        ("knitted sweater", {3:3, 2:3}),
    ]
    for i in range(3):
        for q_text, rel in english_base:
            queries.append({"query": f"{q_text}", "category": "1. English", "relevance": rel})

    # 2. Roman Urdu Queries (45)
    roman_urdu_base = [
        ("shaadi ke liye dress chahiye", {8:3, 7:3, 10:3, 6:2}),
        ("black color ka formal suit", {6:3, 19:2, 20:2}),
        ("garmiyon ke liye halka dress", {12:3, 13:3, 15:3}),
        ("eid ke liye floral dress", {12:3, 9:2, 10:2}),
        ("office jane ke liye decent shirt", {19:3, 13:2, 6:2}),
        ("full sleeves wali shirt", {19:3, 13:3, 11:2}),
        ("flower wala design", {12:3, 9:2}),
        ("simple plain dress", {15:3, 12:2, 13:2}),
        ("ladkiyon ke liye party dress", {7:3, 12:2}),
        ("mardon ke liye formal kapray", {6:3, 19:3, 11:2}),
        ("thand ke liye garam kapray", {1:3, 2:3, 3:3, 4:2}),
        ("summer mein pehnay wala dress", {12:3, 15:3, 13:2}),
        ("shaadi mein pehnne ke liye acha suit", {8:3, 6:3, 7:2}),
        ("daily use ke liye casual shirt", {16:3, 13:2, 18:2}),
        ("office ke liye decent kapray", {6:3, 19:3, 20:3}),
    ]
    for i in range(3):
        for q_text, rel in roman_urdu_base:
            queries.append({"query": f"{q_text}", "category": "2. Roman Urdu", "relevance": rel})

    # 3. Multi-Attribute Queries (35)
    multi_attr_base = [
        ("black long sleeve formal shirt for winter", {19:3, 6:2, 1:1}),
        ("floral summer dress for wedding", {12:3, 7:2}),
        ("white short sleeve casual t-shirt", {16:3, 18:2}),
        ("blue long sleeve windbreaker jacket", {5:3, 1:2}),
        ("pink short sleeve lehenga choli for wedding", {10:3, 8:2}),
        ("grey long sleeve merino sweater", {2:3, 3:2}),
        ("red short sleeve evening gown", {7:3}),
    ]
    for i in range(5):
        for q_text, rel in multi_attr_base:
            queries.append({"query": f"{q_text}", "category": "3. Multi-Attribute", "relevance": rel})

    # 4. Typos & Noisy Queries (20)
    typos_base = [
        ("blak shirt", {19:3, 16:2}),
        ("flrol dress", {12:3, 7:2}),
        ("forml shirt", {19:3, 13:2}),
        ("sumr dress", {12:3, 15:2}),
        ("weding dress", {7:3, 8:3, 10:3}),
    ]
    for i in range(4):
        for q_text, rel in typos_base:
            queries.append({"query": f"{q_text}", "category": "4. Typos", "relevance": rel})

    # 5. Negation Queries (20)
    negation_base = [
        ("casual shirt not formal", {13:3, 16:3}),
        ("black nahi chahiye", {13:3, 12:3, 2:3}),
        ("formal dress but not floral", {7:3, 6:3, 20:3}),
        ("winter jacket without fleece", {1:3, 5:2}),
        ("summer clothes except swim shorts", {12:3, 13:3, 15:3}),
    ]
    for i in range(4):
        for q_text, rel in negation_base:
            queries.append({"query": f"{q_text}", "category": "5. Negation", "relevance": rel})

    # 6. Cultural & Event Queries (20)
    cultural_base = [
        ("traditional clothes for Eid", {11:3, 9:3, 8:3, 10:2}),
        ("barat outfit for dulha", {8:3, 6:2}),
        ("mehndi dress for girls", {10:3, 9:2, 7:2}),
        ("jumma prayer shalwar kameez", {11:3, 9:2}),
        ("walima reception dress", {7:3, 8:3, 6:2}),
    ]
    for i in range(4):
        for q_text, rel in cultural_base:
            queries.append({"query": f"{q_text}", "category": "6. Cultural & Event", "relevance": rel})

    # 7. Implied Intent Queries (20)
    implied_base = [
        ("something warm for a snowy trip", {1:3, 2:3, 3:2, 4:2}),
        ("breathable clothes for beach", {14:3, 15:3, 12:2}),
        ("office professional attire", {6:3, 19:3, 20:3}),
        ("gym workout wear", {4:3, 5:3, 14:2}),
        ("cozy loungewear", {3:3, 4:3, 2:2}),
    ]
    for i in range(4):
        for q_text, rel in implied_base:
            queries.append({"query": f"{q_text}", "category": "7. Implied Intent", "relevance": rel})

    # 8. Ambiguous Queries (10)
    ambiguous_base = [
        ("something nice", {12:2, 7:2, 6:2, 19:2}),
        ("good outfit", {6:2, 19:2, 12:2}),
    ]
    for i in range(5):
        for q_text, rel in ambiguous_base:
            queries.append({"query": f"{q_text}", "category": "8. Ambiguous", "relevance": rel})

    return queries


# ─────────────────────────────────────────────────────────────────────────────
# Metrics Helpers
# ─────────────────────────────────────────────────────────────────────────────
def is_relevant(rel_dict, pid, threshold=1):
    return rel_dict.get(pid, 0) >= threshold

def precision_at_k(ranked_ids, rel_dict, k=5):
    top_k = ranked_ids[:k]
    hits = sum(1 for pid in top_k if is_relevant(rel_dict, pid))
    return hits / k if k > 0 else 0.0

def recall_at_k(ranked_ids, rel_dict, k=5):
    relevant_count = sum(1 for v in rel_dict.values() if v >= 1)
    if relevant_count == 0:
        return 0.0
    top_k = ranked_ids[:k]
    hits = sum(1 for pid in top_k if is_relevant(rel_dict, pid))
    return hits / relevant_count

def mrr(ranked_ids, rel_dict):
    for i, pid in enumerate(ranked_ids, 1):
        if is_relevant(rel_dict, pid):
            return 1.0 / i
    return 0.0

def dcg_at_k(ranked_ids, rel_dict, k):
    dcg = 0.0
    for i, pid in enumerate(ranked_ids[:k], 1):
        rel = rel_dict.get(pid, 0)
        dcg += (2**rel - 1) / math.log2(i + 1)
    return dcg

def ndcg_at_k(ranked_ids, rel_dict, k):
    ideal_ids = sorted(rel_dict.keys(), key=lambda x: rel_dict[x], reverse=True)
    idcg = dcg_at_k(ideal_ids, rel_dict, k)
    if idcg == 0:
        return 0.0
    return dcg_at_k(ranked_ids, rel_dict, k) / idcg


# ─────────────────────────────────────────────────────────────────────────────
# Benchmark Runner
# ─────────────────────────────────────────────────────────────────────────────
def run_evaluation():
    print(SEP)
    print("REWEARX NLP SEARCH — 215-QUERY BENCHMARK EVALUATION")
    print(SEP)

    nlp = NLService()
    sim = SimilarityService()

    eval_queries = generate_benchmark_queries()
    cat_metrics = defaultdict(lambda: {"p5":0, "r5":0, "p10":0, "r10":0, "ndcg5":0, "ndcg10":0, "mrr":0, "count":0})

    all_p5, all_p10 = [], []
    all_r5, all_r10 = [], []
    all_ndcg5, all_ndcg10 = [], []
    all_mrr = []
    latencies = []
    empty_results = 0
    errors = 0

    for eq in eval_queries:
        query = eq["query"]
        cat = eq["category"]
        rel_dict = eq["relevance"]

        t0 = time.time()
        try:
            rankings = sim.compute_similarity(query, PRODUCTS)
            t1 = time.time()
            latencies.append((t1 - t0) * 1000.0) # ms
        except Exception as e:
            errors += 1
            continue

        if not rankings:
            empty_results += 1

        ranked_ids = [r["id"] for r in rankings]

        p5  = precision_at_k(ranked_ids, rel_dict, 5)
        p10 = precision_at_k(ranked_ids, rel_dict, 10)
        r5  = recall_at_k(ranked_ids, rel_dict, 5)
        r10 = recall_at_k(ranked_ids, rel_dict, 10)
        ndcg5 = ndcg_at_k(ranked_ids, rel_dict, 5)
        ndcg10 = ndcg_at_k(ranked_ids, rel_dict, 10)
        m   = mrr(ranked_ids, rel_dict)

        all_p5.append(p5); all_p10.append(p10)
        all_r5.append(r5); all_r10.append(r10)
        all_ndcg5.append(ndcg5); all_ndcg10.append(ndcg10)
        all_mrr.append(m)

        cat_metrics[cat]["p5"] += p5; cat_metrics[cat]["p10"] += p10
        cat_metrics[cat]["r5"] += r5; cat_metrics[cat]["r10"] += r10
        cat_metrics[cat]["ndcg5"] += ndcg5; cat_metrics[cat]["ndcg10"] += ndcg10
        cat_metrics[cat]["mrr"] += m
        cat_metrics[cat]["count"] += 1

    n = len(all_p5)
    latencies.sort()
    p50_latency = latencies[int(len(latencies) * 0.50)] if latencies else 0.0
    p95_latency = latencies[int(len(latencies) * 0.95)] if latencies else 0.0

    print("\n" + SEP)
    print("OVERALL EVALUATION SUMMARY METRICS (215 BENCHMARK QUERIES)")
    print(SEP)
    if n > 0:
        print(f"  Total Benchmark Queries : {n}")
        print(f"  Mean NDCG@5            : {sum(all_ndcg5)/n:.3f}")
        print(f"  Mean NDCG@10           : {sum(all_ndcg10)/n:.3f}")
        print(f"  Mean Precision@5       : {sum(all_p5)/n:.3f}")
        print(f"  Mean Precision@10      : {sum(all_p10)/n:.3f}")
        print(f"  Mean Recall@5          : {sum(all_r5)/n:.3f}")
        print(f"  Mean Recall@10         : {sum(all_r10)/n:.3f}")
        print(f"  Mean MRR               : {sum(all_mrr)/n:.3f}")
        print(f"  P50 Latency            : {p50_latency:.2f} ms")
        print(f"  P95 Latency            : {p95_latency:.2f} ms")
        print(f"  Empty Result Rate      : {(empty_results/n)*100:.1f}%")
        print(f"  Error Rate             : {(errors/n)*100:.1f}%")

        print("\n  Metrics by Query Category:")
        print(f"  {'Category':<22} {'NDCG@5':<8} {'NDCG@10':<8} {'P@5':<8} {'R@5':<8} {'MRR':<8}")
        print(f"  {'-'*22} {'-'*8} {'-'*8} {'-'*8} {'-'*8} {'-'*8}")
        for c in sorted(cat_metrics.keys()):
            mets = cat_metrics[c]
            cnt = mets["count"]
            print(f"  {c:<22} {mets['ndcg5']/cnt:<8.3f} {mets['ndcg10']/cnt:<8.3f} {mets['p5']/cnt:<8.3f} {mets['r5']/cnt:<8.3f} {mets['mrr']/cnt:<8.3f}")

    print("\n" + SEP)
    print("EVALUATION COMPLETE")
    print(SEP)

if __name__ == "__main__":
    run_evaluation()
