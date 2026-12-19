-- 0002_alter_rank_score_precision.sql
-- Expand rank_score precision to hold composite scores >= 1000.

ALTER TABLE supplier_matches
    ALTER COLUMN rank_score TYPE NUMERIC(9, 4);
