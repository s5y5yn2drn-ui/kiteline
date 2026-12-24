function splitLine(line) {
  const cells = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    const c = line[i];

    if (c === '"') {
      quoted = !quoted;
    } else if (c === "," && !quoted) {
      cells.push(cell);
      cell = "";
    } else {
      cell += c;
    }
  }

  return cells;
}

export function parse(text) {
  const [header, ...lines] = text.trim().split("\n");
  const columns = splitLine(header);

  return lines.map((line) => {
    const cells = splitLine(line);
    return Object.fromEntries(columns.map((name, i) => [name, cells[i]]));
  });
}
