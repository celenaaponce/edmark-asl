export function normalize(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9' ]/g, "").replace(/\s+/g, " ").trim();
}

export function checkAnswer(transcript: string, accepted: string[], confidence: number | null, minConf = 0.5) {
  const said = normalize(transcript);
  const match = accepted.some(a => said === normalize(a) || said.split(" ").includes(normalize(a)));
  return { correct: match && (confidence ?? 1) >= minConf, said };
}