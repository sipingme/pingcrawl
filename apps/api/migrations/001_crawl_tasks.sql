-- Migration: Add crawl tasks, login profiles, and results tables
-- Created: 2026-06-28

-- Create enums
DO $$ BEGIN
  CREATE TYPE task_type AS ENUM ('scrape', 'site-search', 'batch');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE task_status AS ENUM ('pending', 'running', 'completed', 'failed', 'paused', 'cancelled');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Login profiles table
CREATE TABLE IF NOT EXISTS login_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL,
  name VARCHAR(255) NOT NULL,
  site VARCHAR(255) NOT NULL,
  storage_state TEXT NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_profiles_team_id ON login_profiles(team_id);
CREATE INDEX IF NOT EXISTS idx_login_profiles_site ON login_profiles(site);

-- Crawl tasks table
CREATE TABLE IF NOT EXISTS crawl_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL,
  name VARCHAR(255) NOT NULL,
  type task_type NOT NULL,
  config JSONB NOT NULL,
  profile_id UUID REFERENCES login_profiles(id) ON DELETE SET NULL,
  schedule JSONB,
  status task_status NOT NULL DEFAULT 'pending',
  progress JSONB,
  error TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crawl_tasks_team_id ON crawl_tasks(team_id);
CREATE INDEX IF NOT EXISTS idx_crawl_tasks_status ON crawl_tasks(status);
CREATE INDEX IF NOT EXISTS idx_crawl_tasks_profile_id ON crawl_tasks(profile_id);
CREATE INDEX IF NOT EXISTS idx_crawl_tasks_created_at ON crawl_tasks(created_at DESC);

-- Crawl results table
CREATE TABLE IF NOT EXISTS crawl_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES crawl_tasks(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  status_code INTEGER,
  markdown TEXT,
  html TEXT,
  raw_html TEXT,
  metadata JSONB,
  error TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crawl_results_task_id ON crawl_results(task_id);
CREATE INDEX IF NOT EXISTS idx_crawl_results_created_at ON crawl_results(created_at DESC);

-- Search results table
CREATE TABLE IF NOT EXISTS search_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES crawl_tasks(id) ON DELETE CASCADE,
  site VARCHAR(255) NOT NULL,
  query TEXT NOT NULL,
  results JSONB NOT NULL,
  source VARCHAR(50),
  count INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_search_results_task_id ON search_results(task_id);
CREATE INDEX IF NOT EXISTS idx_search_results_site ON search_results(site);
CREATE INDEX IF NOT EXISTS idx_search_results_created_at ON search_results(created_at DESC);

-- Auto-update updated_at trigger for login_profiles
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_login_profiles_updated_at
  BEFORE UPDATE ON login_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_crawl_tasks_updated_at
  BEFORE UPDATE ON crawl_tasks
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Comments
COMMENT ON TABLE login_profiles IS 'Stores browser login states (cookies + localStorage) for authenticated scraping';
COMMENT ON TABLE crawl_tasks IS 'Crawl/scrape tasks with scheduling and progress tracking';
COMMENT ON TABLE crawl_results IS 'Individual page scrape results from crawl tasks';
COMMENT ON TABLE search_results IS 'Site-specific search results from site-search tasks';
