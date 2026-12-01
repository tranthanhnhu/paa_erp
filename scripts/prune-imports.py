"""Remove unused named imports reported by `tsc` (TS6133/TS6192). Dev helper."""
import re, subprocess, sys, collections
out = subprocess.run(['npx', 'tsc', '-p', 'tsconfig.app.json', '--noEmit'], capture_output=True, text=True).stdout
unused = collections.defaultdict(set)
for line in out.splitlines():
    m = re.match(r"(src/[^(]+)\((\d+),\d+\): error TS6133: '([^']+)' is declared but its value is never read", line)
    if m: unused[m.group(1)].add((int(m.group(2)), m.group(3)))
for path, items in unused.items():
    lines = open(path).read().split('\n')
    for ln, name in sorted(items, reverse=True):
        # only handle names inside an import { ... } statement (possibly multi-line)
        start = ln - 1
        while start >= 0 and not lines[start].lstrip().startswith('import'):
            start -= 1
            if ln - 1 - start > 15: start = -1; break
        if start < 0: continue
        end = start
        while 'from' not in lines[end]: end += 1
        stmt = '\n'.join(lines[start:end + 1])
        new = re.sub(r'(?<![\w$])(type\s+)?' + re.escape(name) + r'(\s+as\s+\w+)?\s*,\s*', '', stmt, count=1)
        if new == stmt:
            new = re.sub(r',\s*(type\s+)?' + re.escape(name) + r'(?![\w$])', '', stmt, count=1)
        if new == stmt:
            new = re.sub(r'\{\s*(type\s+)?' + re.escape(name) + r'\s*\}', '{}', stmt, count=1)
        if re.search(r'import\s*\{\s*\}\s*from', new) or re.search(r'import\s+type\s*\{\s*\}\s*from', new):
            new = ''
        lines[start:end + 1] = new.split('\n') if new else []
    open(path, 'w').write('\n'.join(lines))
    print(path, len(items))
