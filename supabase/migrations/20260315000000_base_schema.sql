DO $$ BEGIN
  CREATE TYPE public.ai_provider AS ENUM ('gemini', 'flux', 'fal', 'fireworks');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_active_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  generation_count INTEGER DEFAULT 0,
  max_generations INTEGER DEFAULT 10
);

-- Uploaded images
CREATE TABLE IF NOT EXISTS public.uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  original_filename TEXT,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Generation requests
CREATE TABLE IF NOT EXISTS public.generations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
  upload_id UUID REFERENCES uploads(id) ON DELETE SET NULL,
  style_description TEXT,
  personal_context TEXT,
  language VARCHAR(5) DEFAULT 'en',
  status VARCHAR(20) DEFAULT 'pending', -- pending, processing, completed, failed
  provider public.ai_provider,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE
);

-- Style previews
CREATE TABLE IF NOT EXISTS public.style_previews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  generation_id UUID REFERENCES generations(id) ON DELETE CASCADE,
  style_name VARCHAR(50) NOT NULL,
  fidelity_level VARCHAR(20) NOT NULL,
  preview_storage_path TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Generated sticker packs
CREATE TABLE IF NOT EXISTS public.sticker_packs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  generation_id UUID REFERENCES generations(id) ON DELETE CASCADE,
  style_preview_id UUID REFERENCES style_previews(id) ON DELETE SET NULL,
  style_name VARCHAR(50) NOT NULL,
  zip_storage_path TEXT,
  marketplace_zip_path TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Individual stickers
CREATE TABLE IF NOT EXISTS public.stickers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pack_id UUID REFERENCES sticker_packs(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  sequence_number INTEGER NOT NULL, -- 1-10
  emotion VARCHAR(50),
  has_text BOOLEAN DEFAULT false,
  text_content TEXT,
  prompt_used TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_sessions_last_active ON sessions(last_active_at);
CREATE INDEX IF NOT EXISTS idx_generations_session ON generations(session_id);
CREATE INDEX IF NOT EXISTS idx_sticker_packs_generation ON sticker_packs(generation_id);
CREATE INDEX IF NOT EXISTS idx_stickers_pack ON stickers(pack_id);

ALTER TABLE public.style_previews ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.sessions, public.uploads, public.generations, public.style_previews,
  public.sticker_packs, public.stickers TO service_role;
