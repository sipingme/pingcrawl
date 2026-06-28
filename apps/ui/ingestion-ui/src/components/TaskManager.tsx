import { useState, useEffect } from "react";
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
  Loader2,
  Plus,
  List,
  Database,
  Key,
  Play,
  Pause,
  Trash2,
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
} from "lucide-react";

const API_URL = "http://localhost:3002";
const API_KEY = "";

type Tab = "create" | "tasks" | "results" | "profiles";
type TaskType = "scrape" | "site-search" | "batch";
type TaskStatus = "pending" | "running" | "completed" | "failed" | "paused" | "cancelled";

interface Profile {
  id: string;
  name: string;
  site: string;
  expiresAt: string | null;
  createdAt: string;
}

interface Task {
  id: string;
  name: string;
  type: TaskType;
  status: TaskStatus;
  progress: { completed: number; total: number } | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export default function TaskManager() {
  const [tab, setTab] = useState<Tab>("create");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create task state
  const [taskName, setTaskName] = useState("");
  const [taskType, setTaskType] = useState<TaskType>("scrape");
  const [urls, setUrls] = useState("");
  const [site, setSite] = useState("toutiao");
  const [queries, setQueries] = useState("");
  const [selectedProfile, setSelectedProfile] = useState("");

  // Lists
  const [tasks, setTasks] = useState<Task[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [taskResults, setTaskResults] = useState<any[]>([]);

  // Profile creation
  const [newProfileName, setNewProfileName] = useState("");
  const [newProfileSite, setNewProfileSite] = useState("");
  const [loginUrl, setLoginUrl] = useState("");

  useEffect(() => {
    if (tab === "tasks") {
      loadTasks();
      const interval = setInterval(loadTasks, 3000); // Poll every 3s
      return () => clearInterval(interval);
    } else if (tab === "profiles") {
      loadProfiles();
    }
  }, [tab]);

  async function loadTasks() {
    try {
      const res = await fetch(`${API_URL}/v2/tasks`, {
        headers: { Authorization: `Bearer ${API_KEY}` },
      });
      const data = await res.json();
      if (data.success) {
        setTasks(data.tasks);
      }
    } catch (e) {
      console.error("Failed to load tasks", e);
    }
  }

  async function loadProfiles() {
    try {
      const res = await fetch(`${API_URL}/v2/profiles`, {
        headers: { Authorization: `Bearer ${API_KEY}` },
      });
      const data = await res.json();
      if (data.success) {
        setProfiles(data.profiles);
      }
    } catch (e) {
      console.error("Failed to load profiles", e);
    }
  }

  async function createTask() {
    setLoading(true);
    setError(null);
    try {
      let config: any = {};
      if (taskType === "scrape" || taskType === "batch") {
        config.urls = urls.split("\n").filter((u) => u.trim());
        if (taskType === "batch") config.concurrency = 3;
      } else if (taskType === "site-search") {
        config.site = site;
        config.action = "search";
        config.queries = queries.split("\n").filter((q) => q.trim());
      }

      const res = await fetch(`${API_URL}/v2/tasks`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({
          name: taskName,
          type: taskType,
          config,
          profileId: selectedProfile || undefined,
        }),
      });

      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      alert("Task created successfully!");
      setTab("tasks");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function cancelTask(taskId: string) {
    try {
      const res = await fetch(`${API_URL}/v2/tasks/${taskId}/cancel`, {
        method: "POST",
        headers: { Authorization: `Bearer ${API_KEY}` },
      });
      const data = await res.json();
      if (data.success) {
        loadTasks();
      }
    } catch (e) {
      console.error("Failed to cancel task", e);
    }
  }

  async function viewTaskResults(task: Task) {
    setSelectedTask(task);
    try {
      const res = await fetch(`${API_URL}/v2/tasks/${task.id}`, {
        headers: { Authorization: `Bearer ${API_KEY}` },
      });
      const data = await res.json();
      if (data.success) {
        setTaskResults(data.crawlResults || data.searchResults || []);
      }
    } catch (e) {
      console.error("Failed to load results", e);
    }
  }

  async function createProfile() {
    setLoading(true);
    setError(null);
    try {
      // Step 1: Call /login to get storageState
      const loginRes = await fetch(`${API_URL}/v2/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({ url: loginUrl, timeout: 120000 }),
      });
      const loginData = await loginRes.json();
      if (!loginData.success) throw new Error(loginData.error);

      // Step 2: Save profile
      const profileRes = await fetch(`${API_URL}/v2/profiles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({
          name: newProfileName,
          site: newProfileSite,
          storageState: loginData.storageState,
        }),
      });
      const profileData = await profileRes.json();
      if (!profileData.success) throw new Error(profileData.error);

      alert("Profile created successfully!");
      loadProfiles();
      setNewProfileName("");
      setNewProfileSite("");
      setLoginUrl("");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function deleteProfile(profileId: string) {
    if (!confirm("Delete this profile?")) return;
    try {
      await fetch(`${API_URL}/v2/profiles/${profileId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${API_KEY}` },
      });
      loadProfiles();
    } catch (e) {
      console.error("Failed to delete profile", e);
    }
  }

  async function refreshProfile(profileId: string, site: string) {
    setLoading(true);
    try {
      const url = `https://${site}`;
      await fetch(`${API_URL}/v2/profiles/${profileId}/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({ url }),
      });
      alert("Profile refreshed!");
      loadProfiles();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const tabs = [
    { id: "create" as Tab, label: "Create Task", icon: Plus },
    { id: "tasks" as Tab, label: "Tasks", icon: List },
    { id: "results" as Tab, label: "Results", icon: Database },
    { id: "profiles" as Tab, label: "Profiles", icon: Key },
  ];

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4">
      {/* Tab Switcher */}
      <div className="flex gap-2">
        {tabs.map((t) => (
          <Button
            key={t.id}
            variant={tab === t.id ? "default" : "outline"}
            onClick={() => setTab(t.id)}
          >
            <t.icon className="w-4 h-4 mr-2" />
            {t.label}
          </Button>
        ))}
      </div>

      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <p className="text-sm text-destructive">{error}</p>
          </CardContent>
        </Card>
      )}

      {/* Create Task Tab */}
      {tab === "create" && (
        <Card>
          <CardHeader>
            <CardTitle>Create New Task</CardTitle>
            <CardDescription>
              Configure a scraping or search task
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Task Name</Label>
              <Input
                value={taskName}
                onChange={(e) => setTaskName(e.target.value)}
                placeholder="My scraping task"
              />
            </div>

            <div className="space-y-2">
              <Label>Task Type</Label>
              <div className="flex gap-2">
                {(["scrape", "site-search", "batch"] as TaskType[]).map((t) => (
                  <Button
                    key={t}
                    variant={taskType === t ? "default" : "outline"}
                    onClick={() => setTaskType(t)}
                  >
                    {t}
                  </Button>
                ))}
              </div>
            </div>

            {(taskType === "scrape" || taskType === "batch") && (
              <div className="space-y-2">
                <Label>URLs (one per line)</Label>
                <textarea
                  className="w-full min-h-32 p-2 border rounded-md"
                  value={urls}
                  onChange={(e) => setUrls(e.target.value)}
                  placeholder="https://example.com/page1&#10;https://example.com/page2"
                />
              </div>
            )}

            {taskType === "site-search" && (
              <>
                <div className="space-y-2">
                  <Label>Site</Label>
                  <Input
                    value={site}
                    onChange={(e) => setSite(e.target.value)}
                    placeholder="toutiao"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Queries (one per line)</Label>
                  <textarea
                    className="w-full min-h-32 p-2 border rounded-md"
                    value={queries}
                    onChange={(e) => setQueries(e.target.value)}
                    placeholder="AI agent&#10;machine learning"
                  />
                </div>
              </>
            )}

            <div className="space-y-2">
              <Label>Login Profile (optional)</Label>
              <select
                className="w-full p-2 border rounded-md"
                value={selectedProfile}
                onChange={(e) => setSelectedProfile(e.target.value)}
              >
                <option value="">No profile (public mode)</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.site})
                  </option>
                ))}
              </select>
            </div>
          </CardContent>
          <CardFooter>
            <Button onClick={createTask} disabled={loading || !taskName}>
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Task
                </>
              )}
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Tasks Tab */}
      {tab === "tasks" && (
        <div className="space-y-3">
          {tasks.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-center text-muted-foreground">
                No tasks yet. Create one to get started.
              </CardContent>
            </Card>
          ) : (
            tasks.map((task) => (
              <Card key={task.id}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-lg">{task.name}</CardTitle>
                      <CardDescription>
                        {task.type} · {task.status}
                        {task.progress && (
                          <span>
                            {" "}
                            · {task.progress.completed}/{task.progress.total}
                          </span>
                        )}
                      </CardDescription>
                    </div>
                    <div className="flex gap-2">
                      <StatusIcon status={task.status} />
                      {task.status === "running" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => cancelTask(task.id)}
                        >
                          <Pause className="w-4 h-4" />
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          viewTaskResults(task);
                          setTab("results");
                        }}
                      >
                        View Results
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                {task.progress && (
                  <CardContent>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div
                        className="bg-primary h-2 rounded-full transition-all"
                        style={{
                          width: `${(task.progress.completed / task.progress.total) * 100}%`,
                        }}
                      />
                    </div>
                  </CardContent>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {/* Results Tab */}
      {tab === "results" && (
        <Card>
          <CardHeader>
            <CardTitle>
              {selectedTask ? `Results: ${selectedTask.name}` : "Select a task"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!selectedTask ? (
              <p className="text-muted-foreground">
                Go to Tasks tab and click "View Results"
              </p>
            ) : taskResults.length === 0 ? (
              <p className="text-muted-foreground">No results yet</p>
            ) : (
              <div className="space-y-3">
                {taskResults.map((result, i) => (
                  <div key={i} className="border rounded-md p-3 space-y-2">
                    <p className="text-sm font-medium">
                      {result.url || result.query}
                    </p>
                    {result.markdown && (
                      <pre className="text-xs bg-muted p-2 rounded max-h-32 overflow-auto">
                        {result.markdown.substring(0, 500)}...
                      </pre>
                    )}
                    {result.results && (
                      <p className="text-xs text-muted-foreground">
                        {result.results.length} search results
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Profiles Tab */}
      {tab === "profiles" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Create Login Profile</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Profile Name</Label>
                <Input
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  placeholder="My Toutiao Account"
                />
              </div>
              <div className="space-y-2">
                <Label>Site</Label>
                <Input
                  value={newProfileSite}
                  onChange={(e) => setNewProfileSite(e.target.value)}
                  placeholder="toutiao.com"
                />
              </div>
              <div className="space-y-2">
                <Label>Login URL</Label>
                <Input
                  value={loginUrl}
                  onChange={(e) => setLoginUrl(e.target.value)}
                  placeholder="https://www.toutiao.com"
                />
              </div>
            </CardContent>
            <CardFooter>
              <Button
                onClick={createProfile}
                disabled={loading || !newProfileName || !loginUrl}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Logging in...
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 mr-2" />
                    Create Profile
                  </>
                )}
              </Button>
            </CardFooter>
          </Card>

          <div className="space-y-3">
            {profiles.map((profile) => (
              <Card key={profile.id}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-lg">{profile.name}</CardTitle>
                      <CardDescription>{profile.site}</CardDescription>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => refreshProfile(profile.id, profile.site)}
                      >
                        <RefreshCw className="w-4 h-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => deleteProfile(profile.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StatusIcon({ status }: { status: TaskStatus }) {
  if (status === "completed")
    return <CheckCircle className="w-5 h-5 text-green-500" />;
  if (status === "failed") return <XCircle className="w-5 h-5 text-red-500" />;
  if (status === "running")
    return <Play className="w-5 h-5 text-blue-500 animate-pulse" />;
  return <Clock className="w-5 h-5 text-gray-400" />;
}
