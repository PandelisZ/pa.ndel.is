// Snapshot daily commit counts for the projects on the homepage into data/activity.json.
// Usage: npm run activity   (needs the `gh` CLI, logged in)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const AUTHOR = 'PandelisZ';
const WEEKS = 13;
const REPOS = {
  roder: 'RoderAI/roder',
  'roder-desktop': 'RoderAI/roder-desktop',
  vci: 'PandelisZ/cryptographically-verifiable-ci-runner',
  rumomail: 'PandelisZ/rumomail',
  'codex-remote': 'PandelisZ/codex-remote',
  searchlight: 'PandelisZ/searchlight',
  tuiwright: 'PandelisZ/tuiwright',
  'claude-agent-sdk-rust': 'PandelisZ/claude-agent-sdk-rust'
};

const DAY = 86400000;
const to = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
const days = Array.from({ length: WEEKS * 7 }, (_, i) =>
  new Date(to - (WEEKS * 7 - 1 - i) * DAY).toISOString().slice(0, 10));

const projects = {};
for (const [id, repo] of Object.entries(REPOS)) {
  const out = execFileSync('gh', ['api', '--paginate',
    `repos/${repo}/commits?author=${AUTHOR}&since=${days[0]}T00:00:00Z&per_page=100`,
    '--jq', '.[].commit.author.date[:10]'], { encoding: 'utf8' });
  const counts = Object.fromEntries(days.map(d => [d, 0]));
  out.split('\n').forEach(d => { if (d in counts) counts[d]++; });
  projects[id] = { repo, commits: days.map(d => counts[d]) };
}

const file = path.join(__dirname, '..', 'data', 'activity.json');
fs.writeFileSync(file, JSON.stringify({ from: days[0], to: days[days.length - 1], projects }) + '\n');
for (const [id, p] of Object.entries(projects)) console.log(id, p.commits.reduce((a, b) => a + b, 0));
