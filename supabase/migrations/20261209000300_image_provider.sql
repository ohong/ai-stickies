ALTER TABLE generation_jobs
  ADD COLUMN image_provider text CHECK (image_provider IN ('runway', 'nano-banana-3'));

UPDATE generation_jobs SET image_provider = 'runway';
