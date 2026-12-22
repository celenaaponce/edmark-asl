import { useRef, useState } from "react";

export default function RecognizerTest() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const add = (s: string) => setLog(l => [`${new Date().toLocaleTimeString()}  ${s}`, ...l]);

  async function connect() {
    try {
      add("Getting client secret…");
      const secretRes = await fetch("/api/realtime-secret", { method: "POST" });
      const secretJson = await secretRes.json();
      if (!secretRes.ok) { add(`Secret error: ${JSON.stringify(secretJson)}`); return; }
      const { client_secret, ice_servers } = secretJson;
      add("Got client secret");

      const pc = new RTCPeerConnection({ iceServers: ice_servers });
      pcRef.current = pc;
      pc.onconnectionstatechange = () => add(`connection: ${pc.connectionState}`);

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      videoRef.current!.srcObject = stream;
      stream.getAudioTracks().forEach(t => pc.addTrack(t, stream)); // audio first
      stream.getVideoTracks().forEach(t => pc.addTrack(t, stream)); // then video

      const dc = pc.createDataChannel("sign-speak-events");
      dc.onopen = () => add("data channel open");
      dc.onclose = () => add("data channel closed");
      dc.onmessage = e => {
        const ev = JSON.parse(e.data);
        if (ev.type === "slr.transcript.done") add(`FINAL: ${ev.text} (conf ${ev.confidence})`);
        else if (ev.type === "slr.transcript.delta") add(`… ${ev.text}`);
        else if (ev.type === "error") add(`ERROR: ${JSON.stringify(ev)}`);
        else add(ev.type);
      };
      dcRef.current = dc;

      await pc.setLocalDescription(await pc.createOffer());
      // Wait for ICE gathering so we don't need trickle ICE for this test
      await new Promise<void>(resolve => {
        if (pc.iceGatheringState === "complete") return resolve();
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === "complete") resolve();
        };
        setTimeout(resolve, 3000); // don't wait forever
      });

      add("Sending offer…");
      const ans = await fetch("https://api.sign-speak.com/v1/realtime/calls", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${client_secret.value}`,
          "Content-Type": "application/sdp",
        },
        body: pc.localDescription!.sdp,
      });
      const answerText = await ans.text();
      if (!ans.ok) { add(`Offer error ${ans.status}: ${answerText}`); return; }

      await pc.setRemoteDescription({ type: "answer", sdp: answerText });
      add("Connected, waiting for admission…");
    } catch (err: any) {
      add(`Crash: ${err?.message ?? err}`);
      console.error(err);
    }
  }

  function send(type: string) {
    const dc = dcRef.current;
    if (!dc || dc.readyState !== "open") { add(`Can't send ${type}: data channel not open`); return; }
    dc.send(JSON.stringify({ type, event_id: crypto.randomUUID() }));
    add(`sent ${type}`);
  }

  function hangUp() {
    pcRef.current?.close();
    (videoRef.current?.srcObject as MediaStream | null)?.getTracks().forEach(t => t.stop());
    add("Hung up");
  }

  return (
    <div style={{ padding: 20, fontFamily: "sans-serif" }}>
      <h2>Recognizer test</h2>
      <video ref={videoRef} autoPlay muted playsInline width={480} style={{ background: "#000" }} />
      <div style={{ display: "flex", gap: 8, margin: "12px 0" }}>
        <button onClick={connect}>Connect</button>
        <button onClick={() => send("slr.start")}>Start signing</button>
        <button onClick={() => send("slr.stop")}>Stop</button>
        <button onClick={hangUp}>Hang up</button>
      </div>
      <pre style={{ background: "#f4f4f4", padding: 12, maxHeight: 400, overflow: "auto" }}>
        {log.join("\n")}
      </pre>
    </div>
  );
}