// only the loopback game launchers can request a phone session.
const games = new Set(
  [8765, 8775, 8785, 8795, 8805, 8815].flatMap((port) => [
    "http://127.0.0.1:" + port,
    "http://localhost:" + port,
  ]),
);

export function canPairPhone(origin) {
  return games.has(origin);
}
