package com.qalami.app;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

/**
 * "Show on the computer": a tiny web server on the tablet. The computer opens the address in a
 * browser and sees the page you are writing on, live. Frames are JPEG pictures the page sends in;
 * the browser asks for the next one and waits until it is there. No Android APIs (tested on the JVM).
 */
public class Cast {
    static final int PORT = 8790;
    private volatile ServerSocket server;
    private final Object lock = new Object();
    private byte[] frame;
    private int ver;
    private volatile long lastSeen;

    /** Starts (or keeps) the server; returns the address to type on the computer, or null without Wi-Fi. */
    public synchronized String start() {
        String ip = Sync.myIp();
        if (ip == null) return null;
        if (server == null || server.isClosed()) {
            try {
                server = new ServerSocket(); server.setReuseAddress(true); server.bind(new InetSocketAddress(PORT));
            } catch (Exception e) { server = null; return null; }
            final ServerSocket ss = server;
            Thread t = new Thread(() -> {
                while (!ss.isClosed()) {
                    try { final Socket s = ss.accept(); Thread h = new Thread(() -> serve(s)); h.setDaemon(true); h.start(); }
                    catch (Exception e) { if (ss.isClosed()) break; }
                }
            });
            t.setDaemon(true); t.start();
        }
        return "http://" + ip + ":" + PORT;
    }

    public boolean on() { ServerSocket s = server; return s != null && !s.isClosed(); }

    public synchronized void stop() {
        try { if (server != null) server.close(); } catch (Exception e) {}
        server = null;
        synchronized (lock) { frame = null; lock.notifyAll(); }
    }

    public void frame(byte[] jpg) { synchronized (lock) { frame = jpg; ver++; lock.notifyAll(); } }

    /** true while a computer has asked for a picture in the last few seconds */
    public boolean watched() { return System.currentTimeMillis() - lastSeen < 4000; }

    private void serve(Socket s) {
        try (Socket sock = s) {
            sock.setSoTimeout(20000);
            BufferedReader in = new BufferedReader(new InputStreamReader(sock.getInputStream(), StandardCharsets.ISO_8859_1));
            String line = in.readLine(); if (line == null) return;
            String h; while ((h = in.readLine()) != null && !h.isEmpty()) {}
            String[] parts = line.split(" "); if (parts.length < 2) return;
            String path = parts[1];
            OutputStream out = sock.getOutputStream();
            if (path.equals("/") || path.startsWith("/?")) { send(out, "200 OK", "text/html; charset=utf-8", PAGE.getBytes(StandardCharsets.UTF_8), null); return; }
            if (path.startsWith("/f")) {
                int after = -1;
                int q = path.indexOf("v="); if (q >= 0) try { after = Integer.parseInt(path.substring(q + 2).replaceAll("\\D.*", "")); } catch (Exception e) {}
                lastSeen = System.currentTimeMillis();
                byte[] img; int v;
                synchronized (lock) {
                    long end = System.currentTimeMillis() + 12000;
                    while ((frame == null || ver == after) && on()) {
                        long left = end - System.currentTimeMillis(); if (left <= 0) break;
                        lock.wait(left);
                    }
                    img = frame; v = ver;
                }
                lastSeen = System.currentTimeMillis();
                if (img == null || v == after) { send(out, "204 No Content", "text/plain", new byte[0], null); return; }
                send(out, "200 OK", "image/jpeg", img, "X-V: " + v + "\r\n");
                return;
            }
            send(out, "404 Not Found", "text/plain", new byte[0], null);
        } catch (Exception e) {}
    }

    private static void send(OutputStream out, String status, String type, byte[] body, String extra) throws Exception {
        String head = "HTTP/1.1 " + status + "\r\nContent-Type: " + type + "\r\nContent-Length: " + body.length
                + "\r\nCache-Control: no-store\r\nConnection: close\r\n" + (extra == null ? "" : extra) + "\r\n";
        out.write(head.getBytes(StandardCharsets.ISO_8859_1)); out.write(body); out.flush();
    }

    static final String PAGE = "<!DOCTYPE html><html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\"><title>قلمي</title>"
        + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
        + "<style>html,body{margin:0;height:100%;background:#1b1e2b;overflow:hidden;font-family:system-ui,Segoe UI,Tahoma,sans-serif}"
        + "img{position:fixed;inset:0;width:100%;height:100%;object-fit:contain;display:block}"
        + "#st{position:fixed;top:14px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.65);color:#fff;padding:8px 16px;border-radius:999px;font-size:15px;transition:opacity .4s;pointer-events:none}"
        + "#fs{position:fixed;bottom:14px;left:14px;background:rgba(0,0,0,.55);color:#fff;border:0;border-radius:10px;padding:8px 14px;font-size:14px;cursor:pointer;opacity:.0;transition:opacity .3s}"
        + "body:hover #fs{opacity:1}</style></head><body>"
        + "<img id=\"im\" alt=\"\"><div id=\"st\">يتصل بقلمي...</div><button id=\"fs\">ملء الشاشة</button>"
        + "<script>const im=document.getElementById('im'),st=document.getElementById('st');let v=-1,t=0;"
        + "const say=(s,keep)=>{st.textContent=s;st.style.opacity=1;clearTimeout(t);if(!keep)t=setTimeout(()=>st.style.opacity=0,1800)};"
        + "document.getElementById('fs').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();"
        + "addEventListener('dblclick',()=>document.getElementById('fs').click());"
        + "let first=true;async function loop(){for(;;){try{const r=await fetch('/f?v='+v,{cache:'no-store'});"
        + "if(r.status===200){v=+r.headers.get('X-V');const b=await r.blob(),u=URL.createObjectURL(b),old=im.src;im.src=u;if(old)setTimeout(()=>URL.revokeObjectURL(old),2000);if(first){first=false;say('متصل بقلمي')}}"
        + "else if(r.status!==204){await new Promise(z=>setTimeout(z,1000))}}"
        + "catch(e){first=true;say('انقطع الاتصال. تأكد إن قلمي مفتوح والعرض شغّال',true);await new Promise(z=>setTimeout(z,1500))}}}loop();</script></body></html>";
}
