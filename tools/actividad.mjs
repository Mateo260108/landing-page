// Writes data/actividad.json with GITHUB_USER's contribution calendar, shown in Contact.
// Run by .github/workflows/actividad.yml. If it cannot be fetched, the file keeps its previous value.
import { writeFile, readFile } from 'node:fs/promises';

const user = process.env.GITHUB_USER || 'Mateo260108';
const token = process.env.GITHUB_TOKEN;
const out = new URL('../data/actividad.json', import.meta.url);
const headers = { 'User-Agent': 'landing-activity-bot', Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` };

async function contributions() {
  if (!token) throw new Error('GITHUB_TOKEN is missing');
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

const prev = await readFile(out, 'utf8').then(JSON.parse).catch(() => ({}));
const contrib = await contributions();   // a failure turns the Action red and leaves the file as it was

if (contrib.total !== prev.contributions?.total || contrib.source !== prev.contributions?.source) {
  await writeFile(out, JSON.stringify({ generatedAt: new Date().toISOString(), source: 'github-action', contributions: contrib }, null, 2) + '\n');
  console.log(`Updated: ${contrib.total} contributions`);
} else {
  console.log('Unchanged');
}
