# A local copy of the live relay on Cloudflare's own runtime. Start it in this folder:
#   mkdir -p /tmp/tls-load && npx workerd serve relay.capnp
using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [ (name = "main", worker = .relay), (name = "disk", disk = (path = "/tmp/tls-load", writable = true)) ],
  sockets = [ (name = "http", address = "127.0.0.1:8788", http = (), service = "main") ]
);
const relay :Workerd.Worker = (
  modules = [ (name = "live-worker.js", esModule = embed "../../../worker-live/live-worker.js") ],
  compatibilityDate = "2026-06-01",
  bindings = [ (name = "ALLOW_LOCAL", text = "1"), (name = "ROOMS", durableObjectNamespace = "LiveRoom") ],
  durableObjectNamespaces = [ (className = "LiveRoom", uniqueKey = "loadtest", enableSql = true) ],
  durableObjectStorage = (localDisk = "disk")
);
