-- No schema change is required here. The previous statement targeted a constraint
-- that does not exist on organization_schedule_overrides and caused upgrades to fail.
SELECT 1;
