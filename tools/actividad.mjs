// Writes data/actividad.json with the latest commit in GITHUB_USER's public repos and, when GITHUB_TOKEN is set,
// the contribution calendar. Run by .github/workflows/actividad.yml. Whatever cannot be fetched keeps its previous value.
import { writeFile, readFile } from 'node:fs/promises';

const user = process.env.GITHUB_USER || 'Mateo260108';
const token = process.env.GITHUB_TOKEN;
const out = new URL('../data/actividad.json', import.meta.url);
const headers = { 'User-Agent': 'landing-activity-bot', Accept: 'application/vnd.github+json' };
if (token) headers.Authorization = `Bearer ${token}`;

const api = path => fetch(`https://api.github.com/${path}`, { headers });

// Reads the repos themselves: the public events feed is delayed and skips pushes.
// Filtering by author leaves out commits made by bots, such as this Action's own.
async function latestCommit() {
  const res = await api(`users/${user}/repos?type=owner&sort=pushed&per_page=10`);
  if (!res.ok) throw new Error(`GitHub repos: ${res.status}`);
  const repos = (await res.json()).filter(r => !r.fork && !r.private && r.size > 0).slice(0, 5);
  const found = await Promise.all(repos.map(async ({ full_name: repo, html_url: repoUrl }) => {
    const r = await api(`repos/${repo}/commits?author=${user}&per_page=1`);
    if (!r.ok) throw new Error(`GitHub commits (${repo}): ${r.status}`);
    const [c] = await r.json();
    return c && {
      repo,
      repoUrl,
      message: c.commit.message.split('\n')[0],
      sha: c.sha,
      url: c.html_url,
      date: c.commit.committer.date
    };
  }));
  return found.filter(Boolean).sort((x, y) => new Date(y.date) - new Date(x.date))[0] ?? null;
}

async function contributions() {
  if (!token) return null;
  const query = `query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar {
    totalContributions weeks { contributionDays { date contributionCount } } } } } }`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { login: user } })
  });
  if (!res.ok) throw new Error(`GitHub GraphQL: ${res.status}`);
  const body = await res.json();
  const cal = body.data?.user?.contributionsCollection?.contributionCalendar;
  if (!cal) throw new Error(`GitHub GraphQL: ${JSON.stringify(body.errors ?? body)}`);
  return {
    total: cal.totalContributions,
    source: 'github-graphql',
    from: cal.weeks[0]?.contributionDays[0]?.date,
    weeks: cal.weeks.map(w => {
      const days = Array(7).fill(null);
      w.contributionDays.forEach(d => { days[new Date(d.date + 'T12:00:00Z').getUTCDay()] = d.contributionCount; });
      return days;
    })
  };
}

// A failure is reported (the Action turns red) but does not stop the other part from being saved.
const attempt = fn => fn().catch(err => { console.error(err.message); process.exitCode = 1; return null; });

const prev = await readFile(out, 'utf8').then(JSON.parse).catch(() => ({}));
const [commit, contrib] = await Promise.all([attempt(latestCommit), attempt(contributions)]);

const newCommit = commit && commit.sha !== prev.sha;
const newContrib = contrib && (contrib.total !== prev.contributions?.total || contrib.source !== prev.contributions?.source);
if (newCommit || newContrib) {
  const data = { ...prev, ...commit, generatedAt: new Date().toISOString(), source: 'github-action' };
  if (contrib) data.contributions = contrib;
  await writeFile(out, JSON.stringify(data, null, 2) + '\n');
  console.log(`Updated: ${data.repo} ${data.sha?.slice(0, 7)}`);
} else {
  console.log('Unchanged');
}
