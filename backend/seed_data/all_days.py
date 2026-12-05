"""
seed_data/all_days.py — Aggregate all 13 days of the Amazon SDE-1 OA curriculum (56 problems)
"""

from seed_data.phase1 import DAYS as PHASE1_DAYS
from seed_data.phase2 import DAYS as PHASE2_DAYS
from seed_data.phase3 import DAYS as PHASE3_DAYS

ALL_DAYS = PHASE1_DAYS + PHASE2_DAYS + PHASE3_DAYS
