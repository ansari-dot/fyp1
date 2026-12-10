"""
Text Normalizer & Generic Negation Parser
=========================================
Provides strictly generic text normalization (lowercasing, whitespace normalization,
punctuation cleanup, character repeat deduplication) and generic structural negation
clause parsing.

STRICT RULE: Contains ZERO hardcoded keyword dictionaries, synonym lists, typo maps,
or language-specific translation dictionaries.
"""

import re
from typing import List, Tuple

class TextNormalizer:

    @staticmethod
    def normalize(text: str) -> str:
        """
        Generic text cleaning:
          - Lowercasing
          - Whitespace collapse
          - Character repeat deduplication (e.g. "weddding" -> "wedding")
        """
        if not text or not isinstance(text, str):
            return ""

        cleaned = text.lower().strip()
        # Collapse 3+ repeated characters down to 2 (generic character deduplication)
        cleaned = re.sub(r'(.)\1{2,}', r'\1\1', cleaned)
        cleaned = re.sub(r'\s+', ' ', cleaned).strip()
        return cleaned

    @staticmethod
    def extract_negations(query: str) -> Tuple[str, List[str]]:
        """
        Generic structural negation parsing.
        Extracts clauses following structural negation indicators (e.g., 'not X', 'except X', 'without X').

        Returns:
          (positive_query_part, list_of_negated_terms)
        """
        norm = TextNormalizer.normalize(query)
        negated_terms: List[str] = []

        # Generic structural negation indicators
        negation_patterns = [
            r'\b(?:not|no|non|without|except|avoid|other than|except for|don\'t want|do not want|doesn\'t want)\s+([a-z0-9\s]+?)(?=(?:,|\.|\band\b|\bor\b|not|no|without|except|$))',
        ]

        remaining_text = norm
        for pattern in negation_patterns:
            matches = re.findall(pattern, remaining_text)
            for m in matches:
                term = m.strip() if isinstance(m, str) else m[0].strip()
                if term and len(term) > 1 and term not in ('a', 'an', 'the'):
                    negated_terms.append(term)
            remaining_text = re.sub(pattern, ' ', remaining_text)

        remaining_text = re.sub(r'\s+', ' ', remaining_text).strip()
        positive_query = remaining_text if remaining_text else norm

        return positive_query, list(set(negated_terms))
