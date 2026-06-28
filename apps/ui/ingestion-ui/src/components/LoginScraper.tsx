import { useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Collapsible,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown, Loader2, LogIn, Search, Globe } from "lucide-react";

const FIRECRAWL_API_URL = "http://localhost:3002";
const FIRECRAWL_API_KEY = "";

type Tab = "login" | "scrape" | "site-search";

export default function LoginScraper() {
  const [tab, setTab] = useState<Tab>("login");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  // Login state
  const [loginUrl, setLoginUrl] = useState("https://www.toutiao.com");
  const [loginTimeout, setLoginTimeout] = useState("120000");

  // Shared storageState
  const [storageState, setStorageState] = useState("");

  // Scrape state
  const [scrapeUrl, setScrapeUrl] = useState("https://www.toutiao.com");

  // Site search state
  const [site, setSite] = useState("toutiao");
  const [action, setAction] = useState("search");
  const [query, setQuery] = useState("AI agent");
  const [extraArgs, setExtraArgs] = useState('{"count": 10}');

  async function doLogin() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`${FIRECRAWL_API_URL}/v2/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${FIRECRAWL_API_KEY}`,
        },
        body: JSON.stringify({
          url: loginUrl,
          timeout: parseInt(loginTimeout) || 120000,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Login failed");
      setStorageState(data.storageState || "");
      setResult(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function doScrape() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const body: any = {
        url: scrapeUrl,
        formats: [{ type: "markdown" }],
        maxAge: 0,
      };
      if (storageState) body.storageState = storageState;

      const res = await fetch(`${FIRECRAWL_API_URL}/v2/scrape`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${FIRECRAWL_API_KEY}`,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Scrape failed");
      setResult(data.data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function doSiteSearch() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      let args: Record<string, any> = { query };
      try {
        args = { ...args, ...JSON.parse(extraArgs) };
      } catch {}

      const body: any = { site, action, args };
      if (storageState) body.storageState = storageState;

      const res = await fetch(`${FIRECRAWL_API_URL}/v2/site-search`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${FIRECRAWL_API_KEY}`,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Site search failed");
      setResult(data.result);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const tabs: { id: Tab; label: string; icon: any }[] = [
    { id: "login", label: "Login", icon: LogIn },
    { id: "scrape", label: "Scrape", icon: Globe },
    { id: "site-search", label: "Site Search", icon: Search },
  ];

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4">
      {/* Storage State Indicator */}
      <div className="flex items-center gap-2 text-sm">
        <div
          className={`w-2.5 h-2.5 rounded-full ${storageState ? "bg-green-500" : "bg-gray-300"}`}
        />
        <span className="text-muted-foreground">
          {storageState
            ? `Login state loaded (${storageState.length} chars)`
            : "No login state — public mode"}
        </span>
        {storageState && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setStorageState("")}
          >
            Clear
          </Button>
        )}
      </div>

      {/* Tab Switcher */}
      <div className="flex gap-2">
        {tabs.map((t) => (
          <Button
            key={t.id}
            variant={tab === t.id ? "default" : "outline"}
            onClick={() => {
              setTab(t.id);
              setResult(null);
              setError(null);
            }}
          >
            <t.icon className="w-4 h-4 mr-2" />
            {t.label}
          </Button>
        ))}
      </div>

      {/* Login Tab */}
      {tab === "login" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Login to Website</CardTitle>
            <CardDescription>
              Opens a headed browser for manual login. Returns storageState
              (cookies + localStorage) for authenticated scraping.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="login-url">Login URL</Label>
              <Input
                id="login-url"
                value={loginUrl}
                onChange={(e) => setLoginUrl(e.target.value)}
                placeholder="https://www.toutiao.com"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="login-timeout">Timeout (ms)</Label>
              <Input
                id="login-timeout"
                type="number"
                value={loginTimeout}
                onChange={(e) => setLoginTimeout(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Browser stays open for this duration so you can log in manually.
              </p>
            </div>
          </CardContent>
          <CardFooter>
            <Button onClick={doLogin} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Waiting for login...
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 mr-2" />
                  Start Login
                </>
              )}
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Scrape Tab */}
      {tab === "scrape" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Scrape with Login State</CardTitle>
            <CardDescription>
              {storageState
                ? "Will inject login cookies into the browser context."
                : "No login state — will scrape as anonymous visitor."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="scrape-url">URL to Scrape</Label>
              <Input
                id="scrape-url"
                value={scrapeUrl}
                onChange={(e) => setScrapeUrl(e.target.value)}
                placeholder="https://www.toutiao.com/article/xxx"
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button onClick={doScrape} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Scraping...
                </>
              ) : (
                <>
                  <Globe className="w-4 h-4 mr-2" />
                  Scrape Page
                </>
              )}
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Site Search Tab */}
      {tab === "site-search" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Site-Specific Search</CardTitle>
            <CardDescription>
              Runs BWS platform scripts in a browser context with login state.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="site">Site</Label>
                <Input
                  id="site"
                  value={site}
                  onChange={(e) => setSite(e.target.value)}
                  placeholder="toutiao"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="action">Action</Label>
                <Input
                  id="action"
                  value={action}
                  onChange={(e) => setAction(e.target.value)}
                  placeholder="search"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="query">Query</Label>
              <Input
                id="query"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="AI agent"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="extra-args">Extra Args (JSON)</Label>
              <Input
                id="extra-args"
                value={extraArgs}
                onChange={(e) => setExtraArgs(e.target.value)}
                placeholder='{"count": 10}'
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button onClick={doSiteSearch} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Searching...
                </>
              ) : (
                <>
                  <Search className="w-4 h-4 mr-2" />
                  Search
                </>
              )}
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Error Display */}
      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <p className="text-sm text-destructive font-medium">Error</p>
            <p className="text-sm text-destructive mt-1">{error}</p>
          </CardContent>
        </Card>
      )}

      {/* Result Display */}
      {result && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Result</CardTitle>
              <Collapsible open={showRaw} onOpenChange={setShowRaw}>
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" size="sm">
                    {showRaw ? "Formatted" : "Raw JSON"}
                    <ChevronDown className="w-4 h-4 ml-1" />
                  </Button>
                </CollapsibleTrigger>
              </Collapsible>
            </div>
          </CardHeader>
          <CardContent>
            {showRaw ? (
              <pre className="text-xs overflow-auto max-h-96 bg-muted p-4 rounded-md">
                {JSON.stringify(result, null, 2)}
              </pre>
            ) : (
              <ResultView result={result} tab={tab} />
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function ResultView({ result, tab }: { result: any; tab: Tab }) {
  if (tab === "login") {
    return (
      <div className="space-y-2">
        <p className="text-sm">
          <span className="font-medium">Cookies:</span>{" "}
          {result.cookies?.length || 0}
        </p>
        <p className="text-sm">
          <span className="font-medium">Origins:</span>{" "}
          {result.origins?.length || 0}
        </p>
        <div className="space-y-1 mt-2">
          {result.cookies?.map((c: any, i: number) => (
            <div
              key={i}
              className="text-xs bg-muted px-2 py-1 rounded flex items-center gap-2"
            >
              <span className="font-mono">{c.name}</span>
              <span className="text-muted-foreground">=</span>
              <span className="font-mono truncate">
                {String(c.value).substring(0, 50)}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tab === "scrape") {
    return (
      <div className="space-y-3">
        {result.metadata?.title && (
          <p className="text-sm font-medium">{result.metadata.title}</p>
        )}
        {result.markdown && (
          <div className="text-sm prose max-w-none overflow-auto max-h-96">
            <pre className="whitespace-pre-wrap text-xs">{result.markdown}</pre>
          </div>
        )}
      </div>
    );
  }

  if (tab === "site-search") {
    const results = result?.results || [];
    return (
      <div className="space-y-2">
        {result?.query && (
          <p className="text-sm text-muted-foreground">
            Query: <span className="font-medium">{result.query}</span>
            {result.source && ` · via ${result.source}`}
            {result.count !== undefined && ` · ${result.count} results`}
          </p>
        )}
        {results.map((r: any, i: number) => (
          <div key={i} className="border rounded-md p-3 space-y-1">
            <p className="text-sm font-medium">
              {r.rank && <span className="text-muted-foreground mr-2">#{r.rank}</span>}
              {r.title}
            </p>
            {r.snippet && (
              <p className="text-xs text-muted-foreground line-clamp-2">
                {r.snippet}
              </p>
            )}
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              {r.source && <span>{r.source}</span>}
              {r.publish_time && <span>{r.publish_time}</span>}
              {r.url && (
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-500 hover:underline truncate"
                >
                  {r.url}
                </a>
              )}
            </div>
          </div>
        ))}
        {results.length === 0 && (
          <p className="text-sm text-muted-foreground">No results found.</p>
        )}
        {result?.error && (
          <p className="text-sm text-destructive">{result.error}</p>
        )}
      </div>
    );
  }

  return null;
}
