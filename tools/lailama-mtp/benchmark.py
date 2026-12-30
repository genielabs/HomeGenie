"""Compare Qwen4 MTP depths or benchmark DFlash2 in an isolated Linux llama-server."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import socket
import statistics
import signal
import subprocess
import tempfile
import time
import urllib.request

HERE = Path(__file__).resolve().parent
RUNTIME = HERE.parents[1] / "src/HomeGenie/bin/Vulkan/net10.0"
MODEL = "Qwen4-35B-A3B-UD-Q3_K_XL-00001-of-00002.gguf"
MODELS = {"q3": MODEL, "q8": "Qwen4-35B-A3B-Q8_0-00001-of-00002.gguf"}
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def memory(pid):
    values = {}
    for path in [Path("/proc/meminfo"), Path(f"/proc/{pid}/status")]:
        for line in path.read_text().splitlines():
            key, _, val = line.partition(":")
            if key in ("MemAvailable", "SwapFree", "VmRSS", "VmHWM"):
                values[key + "KiB"] = int(val.split()[0])
    # Linux accounts file-backed pages separately from device allocations.
    active = False
    rss = mapped = 0
    with open(f"/proc/{pid}/smaps") as sm:
        for line in sm:
            if re.match(r"^[0-9a-f]+-", line):
                active = "00002-of-00002.gguf" in line
            elif active and line.startswith("Rss:"):
                rss += int(line.split()[1])
            elif active and line.startswith("Size:"):
                mapped += int(line.split()[1])
    return dict(values, engramRssKiB=rss, engramMappedKiB=mapped)


def counters(text):
    def metric(name):
        matches = re.findall(r"(?m)^[\w:]*spec_decode_num_" + name +
                             r"_tokens_total(?:\{[^}]*\})?\s+(\S+)", text)
        return sum(int(float(v)) for v in matches)
    return metric("draft"), metric("accepted")


def verify(depth, drafted, accepted):
    if (depth > 0) != (drafted > 0) or not 0 <= accepted <= drafted:
        raise ValueError(f"Unexpected speculative counts: depth {depth}, {drafted} drafts, {accepted} accepted")


DRAFT_SHA = "6105d5449d575c797247cd624b72fe8c36f5507d371285ce1036a902edb8b4ca"


def check_draft(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    if digest.hexdigest() != DRAFT_SHA:
        raise ValueError(f"Incorrect Qwen4 DFlash2 Q4_K_M draft: {path}")


def mode(depth, draft):
    if not depth:
        return "none"
    return "draft-dflash2" if draft and depth == 7 else "draft-mtp"


def vulkan_model_mib(log):
    # Device enumeration, compute and KV buffers alone do not prove weight offload.
    sizes = re.findall(r"\bVulkan0[ \t]+model buffer size[ \t]*=[ \t]*(\d+(?:\.\d+)?)[ \t]+MiB\b", log)
    return sum(map(float, sizes)) if sizes else None


def command(server, model, port, depth, draft=None):
    args = [server, "-m", str(model), "--host", "127.0.0.1", "--port", str(port),
            # b12977 hides native model allocations at the default verbosity (3).
            "-lv", "4", "--metrics", "--no-webui", "--no-cache-prompt", "--cache-ram", "0",
            "--fit", "off", "-np", "1", "-c", "32768", "-b", "512", "-ub", "512",
            "-t", "8", "-tb", "20", "-fa", "on" if draft else "off", "-ctk", "q8_0", "-ctv", "f16",
            "--device", "Vulkan0", "-ngl", "all", "--load-mode", "mmap",
            "--lazy-mode", "auto", "--spec-type", mode(depth, draft)]
    if mode(depth, draft) == "draft-dflash2":
        args += ["-md", str(draft), "--spec-draft-device", "Vulkan0", "--spec-draft-ngl", "all"]
    return args + (["--spec-draft-n-max", str(depth)] if depth else [])


def run(args, folder, prompt, depth):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]

    def request(path, data=None):
        body = json.dumps(data).encode() if data is not None else None
        req = urllib.request.Request(f"http://127.0.0.1:{port}/" + path, body,
                                     {"Content-Type": "application/json"})
        with HTTP.open(req, timeout=600 if body else 5) as response:
            return response.read().decode()

    log = folder / f"depth-{depth}.log"
    draft = getattr(args, "dflash2", None)
    method = mode(depth, draft)
    cmd = command(args.server, args.model, port, depth, draft)
    start = time.monotonic()
    env = {k: v for k, v in os.environ.items() if not k.startswith("LLAMA_ARG_")}
    with log.open("w") as stream:
        proc = subprocess.Popen(cmd, stdout=stream, stderr=subprocess.STDOUT, env=env)
        try:
            while True:
                if proc.poll() is not None or time.monotonic() - start > 240:
                    raise RuntimeError(f"Startup failed: see {log}")
                try:
                    if json.loads(request("health")).get("status") == "ok":
                        break
                except OSError:
                    pass
                time.sleep(.25)
            ready = round(time.monotonic() - start, 3)
            native = re.sub(r"\x1b\[[0-9;]*m", "", log.read_text(errors="replace"))
            size = vulkan_model_mib(native)
            if size is None:
                raise RuntimeError(f"No Vulkan0 model allocation reported. Cannot verify weight offload. See {log}")
            if size <= 0:
                raise RuntimeError(f"Vulkan0 model buffer is zero. Check CPU fallback in {log}")
            print(f"Vulkan0 model buffers: {size:.2f} MiB", flush=True)
            lazy = any("per_layer_token_embd" in s and "lazy read enabled" in s for s in native.splitlines())
            initial = memory(proc.pid)
            print(f"{method} depth={depth} ready={ready}s lazy_log={lazy} {initial}", flush=True)
            for i in range(-1, args.repeats):
                payload = dict(prompt=prompt if i >= 0 else "int main() {", seed=5735+max(0,i),
                               n_predict=args.tokens if i >= 0 else 16, cache_prompt=False,
                               temperature=.4, top_p=.8, top_k=20, min_p=0., repeat_penalty=1.,
                               presence_penalty=1.5, stream=False)
                if draft and i == -1:
                    payload.update(n_predict=32, temperature=0.0, ignore_eos=True)
                before = counters(request("metrics"))
                begin = time.monotonic()
                response = json.loads(request("completion", payload))
                elapsed = time.monotonic() - begin
                if i < 0:
                    if draft:
                        if not response.get("content") or response["timings"]["predicted_n"] < 32:
                            raise ValueError(f"Bad greedy warm-up: {log}")
                        probe = hashlib.sha256(response["content"].encode()).hexdigest()
                        with (folder/"greedy.jsonl").open("a") as out:
                            print(json.dumps(dict(method=method, sha256=probe, text=response["content"])), file=out)
                    continue
                metrics = request("metrics")
                after = counters(metrics)
                drafted, accepted = (a-b for a,b in zip(after, before))
                verify(depth, drafted, accepted)
                if draft and depth:
                    for key in ("draft", "accepted"):
                        if f"spec_decode_num_{key}_tokens_total" not in metrics:
                            raise ValueError(f"Missing {key} counter in {log}")
                t = response["timings"]
                if t["predicted_n"] < args.tokens or t["prompt_n"] <= 0 or response.get("truncated"):
                    raise ValueError(f"Short or truncated sample: {t}")
                if draft and (not response.get("content") or not 0 < t["predicted_per_second"] < float("inf")):
                    raise ValueError(f"Invalid completion or speed: {log}")
                row = dict(method=method, depth=depth,
                           textSha256=hashlib.sha256(response.get("content", "").encode()).hexdigest(), run=i+1, seed=payload["seed"], readySeconds=ready,
                           lazyLog=lazy, memoryReady=initial, memoryAfter=memory(proc.pid),
                           seconds=round(elapsed,3), promptTokens=t["prompt_n"], prefillMs=t["prompt_ms"],
                           tokens=t["predicted_n"], tps=t["predicted_per_second"], decodeMs=t["predicted_ms"],
                           drafted=drafted, accepted=accepted, acceptance=accepted/drafted if drafted else None)
                with (folder/"samples.jsonl").open("a") as out:
                    print(json.dumps(row), file=out)
                print(json.dumps(row), flush=True)
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(15)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()


def resolve_model(path, quant, directory):
    model = path or directory / MODELS[quant]
    if model.name not in MODELS.values():
        raise ValueError("Expected the first Q3 or Q8 split of Qwen4 35B A3B")
    for part in (model, model.with_name(model.name.replace("00001-", "00002-"))):
        if not part.is_file() or not part.stat().st_size:
            raise ValueError(f"Missing or empty model split: {part}")
    return model.resolve()


def wait_for_memory(depth, timeout=120):
    deadline = time.monotonic() + timeout
    while True:
        stats = memory(os.getpid())
        available = stats["MemAvailableKiB"] / 1024**2
        swap = stats["SwapFreeKiB"] / 1024**2
        remaining = max(0, deadline - time.monotonic())
        print(f"depth={depth} available={available:.2f} GiB free swap={swap:.2f} GiB", flush=True)
        if available >= 24:
            return
        if not remaining:
            raise RuntimeError(f"Only {available:.2f} GiB available after {timeout}s. "
                               "Need 24 GiB before loading. Unload other models and retry with --resume.")
        time.sleep(min(5, remaining))


def resume_completed(source, folder, setup, depths):
    old = json.loads((source/"setup.json").read_text())
    # The launcher extracts the same binary under a new temporary path on each run.
    def signature(info):
        return (info["version"], info["promptSha256"], info["draftSha256"],
                info["args"]["tokens"], info["args"]["repeats"],
                [cmd[1:] for cmd in info["commands"]])
    if signature(old) != signature(setup):
        raise ValueError("Cannot resume: model, server, prompt or benchmark settings differ")
    def rows(name):
        return [json.loads(line) for line in (source/name).read_text().splitlines()]
    samples = rows("samples.jsonl")
    probes = rows("greedy.jsonl") if setup["draftSha256"] else []
    done = set()
    for depth in depths:
        method = mode(depth, setup["draftSha256"])
        group = [s for s in samples if s["depth"] == depth]
        if [s["run"] for s in group] != list(range(1, setup["args"]["repeats"]+1)):
            break
        for row in group:
            verify(depth, row["drafted"], row["accepted"])
            if (row["method"] != method or row["tokens"] != setup["args"]["tokens"]
                    or row["seed"] != 5734 + row["run"] or not 0 < row["tps"] < float("inf")):
                raise ValueError("Invalid saved sample")
        if setup["draftSha256"]:
            probe = [r for r in probes if r["method"] == method]
            if len(probe) != 1 or hashlib.sha256(probe[0]["text"].encode()).hexdigest() != probe[0]["sha256"]:
                raise ValueError("Missing or invalid saved greedy probe")
            with (folder/"greedy.jsonl").open("a") as out:
                print(json.dumps(probe[0]), file=out)
        with (folder/"samples.jsonl").open("a") as out:
            for row in group:
                print(json.dumps(row), file=out)
        done.add(depth)
        print(f"Reused depth={depth} from {source}", flush=True)
    return done


def main():
    def stop(signum, frame):
        raise SystemExit(128 + signum)
    signal.signal(signal.SIGTERM, stop)
    parser = argparse.ArgumentParser(description=__doc__)
    target = parser.add_mutually_exclusive_group()
    target.add_argument("--model", type=Path, help="First Q3 or Q8 split at a custom path")
    target.add_argument("--quant", choices=MODELS, help="Installed Vulkan model (default: q3)")
    parser.add_argument("--server", default="llama-server")
    parser.add_argument("--dflash2", type=Path, help="HG57.37: compare baseline, MTP3 and DFlash2-7 with FA enabled")
    parser.add_argument("--tokens", type=int, default=256)
    parser.add_argument("--repeats", type=int, default=3)
    parser.add_argument("--output", type=Path, default=RUNTIME/"tmp")
    parser.add_argument("--resume", type=Path, help="Reuse complete measurements from a previous output directory")
    args = parser.parse_args()
    if not 32 <= args.tokens <= 4096 or not 1 <= args.repeats <= 10:
        parser.error("Use 32–4096 tokens and 1–10 repeats")
    try:
        args.model = resolve_model(args.model, args.quant or "q3", RUNTIME/"data/programs/940/unsloth")
    except ValueError as exc:
        parser.error(str(exc))
    args.quant = next(key for key, name in MODELS.items() if name == args.model.name)
    print(f"Target: {args.model}", flush=True)
    if not shutil.which(args.server):
        parser.error("Specify the Vulkan llama-server binary with --server")
    if args.dflash2:
        check_draft(args.dflash2)
    depths = (0, 3, 7) if args.dflash2 else range(4)
    prompt = (HERE / "racer.txt").read_text().rstrip()
    if not Path("/proc/self/smaps").is_file():
        parser.error("Linux procfs is required")
    args.output.mkdir(parents=True, exist_ok=True)
    folder = Path(tempfile.mkdtemp(prefix="dflash2-" if args.dflash2 else "mtp-", dir=args.output))
    print(folder, flush=True)
    version = subprocess.run([args.server, "--version"], capture_output=True, text=True, check=True)
    setup = dict(version=version.stdout+version.stderr,
        args=vars(args), promptSha256=hashlib.sha256(prompt.encode()).hexdigest(),
        draftSha256=DRAFT_SHA if args.dflash2 else None,
        commands=[command(args.server, args.model, 0, d, args.dflash2) for d in depths])
    (folder/"setup.json").write_text(json.dumps(setup, default=str, indent=2))
    done = resume_completed(args.resume, folder, setup, depths) if args.resume else set()
    for depth in depths:
        if depth in done:
            continue
        wait_for_memory(depth)
        run(args, folder, prompt, depth)
    rows = [json.loads(line) for line in (folder/"samples.jsonl").read_text().splitlines()]
    if len({r["promptTokens"] for r in rows}) != 1:
        raise ValueError("Inconsistent prefill token counts")
    for d in depths:
        speed = statistics.median(r["tps"] for r in rows if r["depth"] == d)
        if not d:
            baseline = speed
        samples = [r for r in rows if r["depth"] == d]
        total = sum(r["drafted"] for r in samples)
        accepted = sum(r["accepted"] for r in samples)
        if args.dflash2:
            rss = max(r["memoryAfter"]["VmHWMKiB"] for r in samples) / 1024**2
            free = min(r["memoryAfter"]["MemAvailableKiB"] for r in samples) / 1024**2
            swap = min(r["memoryAfter"]["SwapFreeKiB"] for r in samples) / 1024**2
            print(f"Peak process RSS {rss:.2f} GiB, minimum sampled available RAM {free:.2f} GiB, free swap {swap:.2f} GiB")
        print(f"{mode(d,args.dflash2)} depth={d} median={speed:.2f} t/s change={speed/baseline-1:+.1%}"
              f" accepted={accepted}/{total}")
    if args.dflash2:
        probes = [json.loads(line) for line in (folder/"greedy.jsonl").read_text().splitlines()]
        if len({probe["sha256"] for probe in probes}) > 1:
            print("Greedy warm-ups differ. Check greedy.jsonl for numerical divergence.")
        for seed in sorted({r["seed"] for r in rows}):
            if len({r["textSha256"] for r in rows if r["seed"] == seed}) > 1:
                print(f"Seed {seed}: outputs differ. Sampling can vary across decoding strategies.")


if __name__ == "__main__":
    main()
