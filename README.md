# Fastify request lifecycle on Gregale

Two independent checks for Fastify 5.12.10 on Node 24. One sends a real process signal while a local HTTP/1.1 request is active. The other checks the first application request after a deployed instance has parked. The app has no database and uses synthetic data only.

## Run the local signal checks

Use Node 24 on macOS or Linux. The test needs permission to listen on a temporary loopback port.

```sh
npm ci --ignore-scripts
npm test
```

Each test starts a separate Node process. It waits for the handler to print `sample.started`, sends SIGTERM or SIGINT and checks the complete JSON response, the close header, the order of lifecycle events and a normal process exit. The handler takes 600 ms deliberately. The test deadline is ten seconds.

Try the server locally with `HOST=127.0.0.1 npm start`. From a second terminal, call `curl -fsS http://127.0.0.1:8080/sample`. The total should be 36. The app also provides `/checks/ready`.

The example uses Fastify's [shutdown sequence](https://fastify.dev/docs/latest/Reference/Lifecycle/#shutdown-lifecycle). The HTTP/1.1 response hook asks the client to close a connection if shutdown began before headers were sent. It cannot change headers already sent, end an upgraded WebSocket or guarantee that a slow job will fit within a host's grace period. Do not send a Connection header over HTTP/2.

## Check a real idle wake

Check your [app and compute allowance](https://gregale.dev/pricing). Use a new app name, a signed-in [Gregale CLI](https://gregale.dev/docs/cli) and a single public demo instance. The region used here is in the US.

```sh
APP=fastify-demo-$(date +%s)
gregale deploy --name "$APP" --source=worktree --no-require-authn --rollout immediate --wait
gregale app "$APP" --idle 15
curl -fsS "https://$APP.gregale.app/checks/ready"
sleep 35
gregale app instances "$APP" --all
```

The platform can answer the configured health path `/healthz` at the edge. The separate readiness route should return `{"ready":true}`. Avoid external monitors during this check. Wait until the current release has a parked instance and no resident one. If a resident instance remains, confirm that `$APP` names only the disposable demo, then use `gregale app park "$APP"` and check `gregale app instances "$APP" --all` again. This stops all demo instances. We used explicit parking to test wake behavior independently of idle timing. An old row marked parked is insufficient. A frozen resident instance differs from a parked one.

```sh
node check-wake.js "$APP"
gregale app instances "$APP" --all
```

The first network call goes straight to `/sample`. Expect two different sample IDs, two 200 responses with total 36 and a resident instance after traffic. The marker is generated when JavaScript starts. A snapshot can carry it forward, so it cannot prove process identity. Elapsed times include the simulated 600 ms work, network transit and connection setup. Two requests are insufficient for a latency benchmark.

Idle parking and a signal-driven shutdown are separate operations. This example does not assume that an idle park delivers SIGTERM. When done, check the name in `$APP` and remove only your demo with `gregale app delete "$APP"`.
