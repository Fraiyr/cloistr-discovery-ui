/**
 * Where latency is measured from, in words (spec R23). It comes from one
 * runtime setting, CLOISTR_DISCOVERY_PROBE_LOCATION, served in /config.js as
 * `probeLocation`, so a self-hoster can change it. Cloistr's value is "our
 * server on the US East Coast". Unset or empty: just "our server".
 */
export function probeLocation(): string {
  const config = (window as unknown as {
    __CLOISTR_CONFIG__?: { probeLocation?: unknown };
  }).__CLOISTR_CONFIG__;
  const raw = config?.probeLocation;
  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : 'our server';
}

/** "Latency is how fast a relay answered, measured from <location>." */
export function latencyExplained(): string {
  return `Latency is how fast a relay answered, measured from ${probeLocation()}.`;
}
