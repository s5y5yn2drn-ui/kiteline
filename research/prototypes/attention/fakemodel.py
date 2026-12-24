#!/usr/bin/env python3
"""Scripted model endpoint for driving real coding CLIs without an account.

Speaks OpenAI Responses, OpenAI Chat Completions and Gemini streamGenerateContent. The latest user
message picks the behaviour: 'CMD <shell>' -> shell tool call; 'EDIT' -> write tool; 'ASK' -> question tool;
'SLOW <s>' -> slow streaming; 'THINK <s>' -> silent wait; 'FAIL <code>'; otherwise a short answer.
Every request start/stop is appended to argv[2] as JSONL so it can be used as ground truth.
"""
import json, re, sys, time, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]); LOG = open(sys.argv[2], "a"); LK = threading.Lock(); N = [0]

def log(**k):
    with LK:
        LOG.write(json.dumps(dict(w=time.time(), **k)) + "\n"); LOG.flush()

def text_of(c):
    if isinstance(c, str):
        return c
    if isinstance(c, list):
        return "\n".join(text_of(x.get("text", "")) if isinstance(x, dict) else str(x) for x in c)
    return ""

def tool_for(kind, tools):
    """tools: {name: schema}. Returns (name, args) for the first matching tool."""
    names = list(tools)
    def pick(pats):
        for p in pats:
            for n in names:
                if re.fullmatch(p, n, re.I):
                    return n
    if kind == "cmd":
        return pick(["exec_command", "shell_command", "shell", "local_shell", "run_shell_command", "bash", "execute_command", ".*shell.*", ".*bash.*", ".*exec.*"])
    if kind == "ask":
        return pick(["request_user_input", "ask_user", "question", "ask_user_question", "askuserquestion", ".*ask.*", ".*question.*"])
    if kind == "edit":
        return pick(["write_file", "write", "writefile", "create"])

def args_for(kind, name, schema, payload):
    props = (schema or {}).get("properties", {})
    if kind == "cmd":
        a = {}
        for k, v in props.items():
            if k in ("cmd", "command", "script"):
                a[k] = ["bash", "-lc", payload] if v.get("type") == "array" else payload
        for k in (schema or {}).get("required", []):
            a.setdefault(k, "run a command" if props.get(k, {}).get("type") == "string" else False if props.get(k, {}).get("type") == "boolean" else 1000)
        return a or {"command": payload}
    if kind == "edit":
        a = {}
        for k in props:
            if "path" in k.lower(): a[k] = payload
            if k in ("content", "text"): a[k] = "hello\n"
        return a
    q = {"question": "Use tabs or spaces?", "header": "Indent", "id": "indent",
         "options": [{"label": "Tabs", "description": "tab characters"}, {"label": "Spaces", "description": "space characters"}]}
    item = props.get("questions", {}).get("items", {}).get("properties", {})
    if item:
        q = {k: v for k, v in q.items() if k in item}
        for k, v in item.items():
            if k not in q and k in props.get("questions", {}).get("items", {}).get("required", []):
                q[k] = {"boolean": False, "string": "choice"}.get(v.get("type"), "choice")
        if "type" in item: q["type"] = "choice"
        return {"questions": [q]}
    return {k: v for k, v in q.items() if k in props} or q

def plan(last_user, tail_is_tool, tools):
    if tail_is_tool:
        m = re.search(r"THEN (\d+)", last_user)
        return ("slow", "Continuing independent work " * 10, float(m.group(1))) if m else ("text", "Finished the task.", 0)
    m = re.findall(r"\b(CMD|ESC|ASK|EDIT|SLOW|THINK|FAIL)\b ?([^\n]*)", last_user)
    if not m:
        return ("text", "Hello from the scripted model.", 0)
    k, p = m[-1]
    if k in ("CMD", "ESC") and tools.get("exec", {}).get("_custom"):
        extra = ', sandbox_permissions: "require_escalated", justification: "Allow running this outside the sandbox?"' if k == "ESC" else ""
        return ("custom", "exec", f"const r = await tools.exec_command({{cmd: {json.dumps(p.strip())}, yield_time_ms: 30000{extra}}}); text(r)")
    if k == "ASK" and "request_user_input_async" in tools:
        return ("tool", "request_user_input_async", {"questions": [{"title": "Use tabs or spaces for indentation?", "options": ["Tabs", "Spaces"]}]})
    if k in ("CMD", "ESC", "ASK", "EDIT"):
        kind = {"ESC": "cmd"}.get(k, k.lower()); n = tool_for(kind, tools)
        return ("tool", n, args_for(kind, n, tools.get(n), p.strip())) if n else ("text", f"no tool for {kind}: {sorted(tools)}", 0)
    if k == "SLOW": return ("slow", "word " * 40, float(p or 10))
    if k == "THINK": return ("text", "Thought about it.", float(p or 10))
    return ("fail", int(p or 500), 0)

class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def do_GET(self):
        b = json.dumps({"object": "list", "data": [{"id": "fake", "object": "model"}], "models": []}).encode()
        self.send_response(200); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def sse(self, obj, event=None):
        d = (f"event: {event}\n" if event else "") + "data: " + (obj if isinstance(obj, str) else json.dumps(obj)) + "\n\n"
        self.wfile.write(hex(len(d.encode()))[2:].encode() + b"\r\n" + d.encode() + b"\r\n"); self.wfile.flush()
    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get("content-length") or 0))
        if self.headers.get("content-encoding") == "gzip":
            import gzip; raw = gzip.decompress(raw)
        if self.headers.get("content-encoding") == "zstd":
            self.send_response(415); self.send_header("content-length", "0"); self.end_headers(); return
        try: q = json.loads(raw or b"{}")
        except Exception: q = {}
        if len(sys.argv) > 3: open(sys.argv[3], "ab").write(raw + b"\n")
        N[0] += 1; n = N[0]; path = self.path.split("?")[0]
        kind = "gemini" if "generateContent" in path or "GenerateContent" in path else "resp" if path.endswith("/responses") else "chat" if path.endswith("/chat/completions") else None
        if not kind:
            b = b"{}"; self.send_response(200); self.send_header("content-length", "2"); self.end_headers(); self.wfile.write(b); log(ev="other", path=path); return
        tools, last, tail = {}, "", False
        if kind == "resp":
            for t in q.get("tools", []):
                if t.get("name"): tools[t["name"]] = t.get("parameters")
            for it in q.get("input", []) if isinstance(q.get("input"), list) else []:
                if it.get("type") == "additional_tools":
                    for ns in it["tools"]:
                        for t in ns.get("tools", []): tools[t["name"]] = dict(t.get("parameters") or {}, _ns=ns["name"], _custom=t["type"] == "custom")
                if it.get("role") == "user": last = text_of(it.get("content")); tail = False
                if it.get("type") in ("function_call_output", "custom_tool_call_output"): tail = True
        elif kind == "chat":
            for t in q.get("tools", []) or []: tools[t["function"]["name"]] = t["function"].get("parameters")
            for it in q.get("messages", []):
                if it["role"] == "user": last = text_of(it.get("content")); tail = False
                if it["role"] == "tool": tail = True
        else:
            for t in q.get("tools", []) or []:
                for f in t.get("functionDeclarations", []): tools[f["name"]] = f.get("parametersJsonSchema") or f.get("parameters")
            for it in q.get("contents", []):
                for p in it.get("parts", []):
                    if "functionResponse" in p: tail = True
                    elif "text" in p and it.get("role") == "user": last = p["text"]; tail = False
        what, a, b = plan(last, tail, tools)
        if not tools: what, a, b = "text", "title", 0
        log(ev="start", n=n, kind=kind, plan=what, tool=a if what in ("tool", "custom") else None, main=bool(tools), last=last[-80:], tools=len(tools))
        if what == "fail":
            body = json.dumps({"error": {"message": "scripted failure", "type": "server_error", "code": a}}).encode()
            self.send_response(a); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body); log(ev="end", n=n, fail=a); return
        stream = q.get("stream", True) if kind != "gemini" else "stream" in path
        chunks = [a] if what != "slow" else [w + " " for w in a.split()]
        dt = 0 if what != "slow" else b / len(chunks)
        try:
            if not stream:
                if what == "text": time.sleep(b)
                if kind == "chat": o = {"id": "c", "object": "chat.completion", "created": 1, "model": "fake", "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": a if what != "tool" else ""}}], "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2}}
                elif kind == "gemini": o = {"candidates": [{"content": {"role": "model", "parts": [{"text": a if what != "tool" else "{}"}]}, "finishReason": "STOP"}], "usageMetadata": {"promptTokenCount": 1, "candidatesTokenCount": 1, "totalTokenCount": 2}}
                else: o = {"id": "r", "object": "response", "status": "completed", "output": [{"type": "message", "role": "assistant", "content": [{"type": "output_text", "text": str(a)}]}]}
                body = json.dumps(o).encode(); self.send_response(200); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body); return
            self.send_response(200); self.send_header("content-type", "text/event-stream"); self.send_header("transfer-encoding", "chunked"); self.end_headers()
            if what == "text" and b: time.sleep(b)
            if kind == "chat":
                base = {"id": f"c{n}", "object": "chat.completion.chunk", "created": 1, "model": q.get("model", "fake")}
                if what == "tool":
                    self.sse({**base, "choices": [{"index": 0, "delta": {"role": "assistant", "tool_calls": [{"index": 0, "id": f"call_{n}", "type": "function", "function": {"name": a, "arguments": json.dumps(b)}}]}, "finish_reason": None}]})
                else:
                    for c in chunks: self.sse({**base, "choices": [{"index": 0, "delta": {"role": "assistant", "content": c}, "finish_reason": None}]}); time.sleep(dt)
                self.sse({**base, "choices": [{"index": 0, "delta": {}, "finish_reason": "tool_calls" if what == "tool" else "stop"}], "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15}}); self.sse("[DONE]")
            elif kind == "gemini":
                um = {"promptTokenCount": 10, "candidatesTokenCount": 5, "totalTokenCount": 15}
                if what == "tool": self.sse({"candidates": [{"content": {"role": "model", "parts": [{"functionCall": {"name": a, "args": b}}]}, "finishReason": "STOP", "index": 0}], "usageMetadata": um})
                else:
                    for c in chunks: self.sse({"candidates": [{"content": {"role": "model", "parts": [{"text": c}]}, "index": 0}]}); time.sleep(dt)
                    self.sse({"candidates": [{"content": {"role": "model", "parts": [{"text": ""}]}, "finishReason": "STOP", "index": 0}], "usageMetadata": um})
            else:
                rid = f"resp_{n}"; self.sse({"type": "response.created", "response": {"id": rid, "object": "response", "status": "in_progress", "output": []}}, "response.created")
                if what == "custom":
                    it = {"type": "custom_tool_call", "id": f"ctc_{n}", "call_id": f"call_{n}", "namespace": "functions", "name": a, "input": b, "status": "completed"}
                    self.sse({"type": "response.output_item.added", "output_index": 0, "item": {**it, "input": "", "status": "in_progress"}}, "response.output_item.added")
                    self.sse({"type": "response.output_item.done", "output_index": 0, "item": it}, "response.output_item.done")
                elif what == "tool":
                    it = {"type": "function_call", **({"namespace": tools[a]["_ns"]} if (tools.get(a) or {}).get("_ns") else {}), "id": f"fc_{n}", "call_id": f"call_{n}", "name": a, "arguments": json.dumps(b), "status": "completed"}
                    self.sse({"type": "response.output_item.added", "output_index": 0, "item": {**it, "arguments": "", "status": "in_progress"}}, "response.output_item.added")
                    self.sse({"type": "response.output_item.done", "output_index": 0, "item": it}, "response.output_item.done")
                else:
                    mid = f"msg_{n}"; self.sse({"type": "response.output_item.added", "output_index": 0, "item": {"type": "message", "id": mid, "role": "assistant", "status": "in_progress", "content": []}}, "response.output_item.added")
                    full = ""
                    for c in chunks: full += c; self.sse({"type": "response.output_text.delta", "item_id": mid, "output_index": 0, "content_index": 0, "delta": c}, "response.output_text.delta"); time.sleep(dt)
                    it = {"type": "message", "id": mid, "role": "assistant", "status": "completed", "content": [{"type": "output_text", "text": full, "annotations": []}]}
                    self.sse({"type": "response.output_item.done", "output_index": 0, "item": it}, "response.output_item.done")
                self.sse({"type": "response.completed", "response": {"id": rid, "object": "response", "status": "completed", "output": [it], "usage": {"input_tokens": 10, "output_tokens": 5, "total_tokens": 15, "input_tokens_details": {"cached_tokens": 0}, "output_tokens_details": {"reasoning_tokens": 0}}}}, "response.completed")
            self.wfile.write(b"0\r\n\r\n"); self.wfile.flush(); log(ev="end", n=n)
        except (BrokenPipeError, ConnectionResetError):
            log(ev="abort", n=n)

ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
