package com.qalami.app;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.zip.DataFormatException;
import java.util.zip.Inflater;

import javax.crypto.Cipher;
import javax.crypto.spec.SecretKeySpec;

/** Minimal VNC (RFB) client: VNC password auth, Raw/CopyRect/Hextile/ZRLE, pointer and keys. No Android APIs. */
public class Rfb {
    public interface Listener {
        void onConnected(int w, int h, String name);
        void onResize(int w, int h);
        void onUpdate(int x, int y, int w, int h);
        void onError(String code, String detail);
    }

    public static final int RAW = 0, COPYRECT = 1, HEXTILE = 5, ZRLE = 16, DESKTOP_SIZE = -223;
    public static final String E_CONNECT = "connect", E_NO_VNC_AUTH = "no_vnc_auth", E_AUTH = "auth",
            E_REFUSED = "refused", E_LOST = "lost", E_PROTOCOL = "protocol", E_LISTEN = "listen";

    public static class RfbException extends IOException {
        public final String code;
        RfbException(String code, String detail) { super(detail); this.code = code; }
    }

    private final Listener l;
    private Socket sock;
    private DataInputStream in;
    private OutputStream out;
    private final Inflater zinf = new Inflater();
    private byte[] zout = new byte[1 << 16];
    private byte[] buf = new byte[1 << 16];
    private int zlen, zpos;
    private volatile boolean running;
    public volatile int[] fb = new int[0];
    public volatile int width, height;
    public int[] encodings = {ZRLE, HEXTILE, COPYRECT, RAW, DESKTOP_SIZE};

    public Rfb(Listener l) { this.l = l; }

    /** Connects, authenticates and blocks reading updates until close() or an error. */
    public void run(String host, int port, String password) { run(host, port, password, null); }

    /** Waits for the computer to call in (TightVNC "Attach Listening Viewer"), then works like run(). */
    public void listen(int port, String password, Runnable waiting) { run(null, port, password, waiting); }

    private ServerSocket listener;
    private void run(String host, int port, String password, Runnable waiting) {
        running = true;
        try {
            if (host == null) {
                try {
                    listener = new ServerSocket(); listener.setReuseAddress(true); listener.bind(new InetSocketAddress(port));
                } catch (IOException e) { throw new RfbException(E_LISTEN, String.valueOf(e.getMessage())); }
                if (waiting != null) waiting.run();
                Socket s;
                try { s = listener.accept(); } catch (IOException e) { if (!running) return; throw new RfbException(E_LISTEN, String.valueOf(e.getMessage())); }
                finally { try { listener.close(); } catch (IOException ignored) { } }
                sock = s;
            }
            handshake(host, port, password);
            loop();
        } catch (RfbException e) {
            if (running) l.onError(e.code, e.getMessage());
        } catch (IOException e) {
            if (running) l.onError(sock != null && sock.isConnected() ? E_LOST : E_CONNECT, String.valueOf(e.getMessage()));
        } catch (RuntimeException e) {
            if (running) l.onError(E_PROTOCOL, String.valueOf(e));
        } finally {
            close();
        }
    }

    public void close() {
        running = false;
        try { if (listener != null) listener.close(); } catch (IOException ignored) { }
        try { if (sock != null) sock.close(); } catch (IOException ignored) { }
    }

    private void handshake(String host, int port, String password) throws IOException {
        if (host != null) {
            sock = new Socket();
            try {
                sock.connect(new InetSocketAddress(host, port), 8000);
            } catch (IOException e) {
                throw new RfbException(E_CONNECT, String.valueOf(e.getMessage()));
            }
        }
        sock.setTcpNoDelay(true);
        in = new DataInputStream(new BufferedInputStream(sock.getInputStream(), 1 << 16));
        out = new BufferedOutputStream(sock.getOutputStream(), 1 << 12);

        byte[] v = new byte[12];
        in.readFully(v);
        String ver = new String(v, "US-ASCII");
        if (!ver.startsWith("RFB ")) throw new RfbException(E_PROTOCOL, "not a VNC server: " + ver.trim());
        int major = Integer.parseInt(ver.substring(4, 7)), minor = Integer.parseInt(ver.substring(8, 11));
        int m = (major > 3 || minor >= 8) ? 8 : (minor == 7 ? 7 : 3);
        synchronized (this) { out.write(("RFB 003.00" + m + "\n").getBytes("US-ASCII")); out.flush(); }

        int sec;
        if (m == 3) {
            sec = in.readInt();
            if (sec == 0) throw new RfbException(E_REFUSED, reason());
        } else {
            int n = in.readUnsignedByte();
            if (n == 0) throw new RfbException(E_REFUSED, reason());
            byte[] types = new byte[n];
            in.readFully(types);
            sec = -1;
            for (byte t : types) if (t == 2) sec = 2;
            if (sec < 0) for (byte t : types) if (t == 1) sec = 1;
            if (sec < 0) throw new RfbException(E_NO_VNC_AUTH, "types offered: " + java.util.Arrays.toString(types));
            synchronized (this) { out.write(sec); out.flush(); }
        }
        if (sec == 2) {
            byte[] challenge = new byte[16];
            in.readFully(challenge);
            byte[] resp = des(password == null ? "" : password, challenge);
            synchronized (this) { out.write(resp); out.flush(); }
        }
        if (m == 8 || sec == 2) {
            int res = in.readInt();
            if (res != 0) throw new RfbException(E_AUTH, m == 8 ? reason() : "auth failed");
        }

        synchronized (this) { out.write(1); out.flush(); }
        int w = in.readUnsignedShort(), h = in.readUnsignedShort();
        byte[] pf = new byte[16];
        in.readFully(pf);
        byte[] nb = new byte[in.readInt()];
        in.readFully(nb);
        String name = new String(nb, "UTF-8");
        allocate(w, h);

        synchronized (this) {
            byte[] spf = {0, 0, 0, 0, 32, 24, 0, 1, 0, (byte) 255, 0, (byte) 255, 0, (byte) 255, 16, 8, 0, 0, 0, 0};
            out.write(spf);
            out.write(2);
            out.write(0);
            writeShort(encodings.length);
            for (int e : encodings) writeInt(e);
            out.flush();
        }
        l.onConnected(w, h, name);
        requestUpdate(false);
    }

    private String reason() throws IOException {
        int n = in.readInt();
        if (n < 0 || n > 4096) return "";
        byte[] b = new byte[n];
        in.readFully(b);
        return new String(b, "UTF-8");
    }

    static byte[] des(String password, byte[] challenge) throws IOException {
        byte[] key = new byte[8];
        byte[] pw = password.getBytes("ISO-8859-1");
        for (int i = 0; i < 8 && i < pw.length; i++) key[i] = (byte) (Integer.reverse(pw[i] & 0xff) >>> 24);
        try {
            Cipher c = Cipher.getInstance("DES/ECB/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "DES"));
            return c.doFinal(challenge);
        } catch (Exception e) {
            throw new IOException("DES unavailable: " + e);
        }
    }

    private void allocate(int w, int h) {
        int[] n = new int[w * h];
        java.util.Arrays.fill(n, 0xFF000000);
        fb = n;
        width = w;
        height = h;
    }

    private void writeShort(int v) throws IOException { out.write(v >> 8); out.write(v); }

    private void writeInt(int v) throws IOException { writeShort(v >>> 16); writeShort(v & 0xffff); }

    public void requestUpdate(boolean incremental) throws IOException {
        synchronized (this) {
            out.write(3);
            out.write(incremental ? 1 : 0);
            writeShort(0); writeShort(0); writeShort(width); writeShort(height);
            out.flush();
        }
    }

    /** mask: 1 left, 2 middle, 4 right, 8 wheel up, 16 wheel down. Safe to call from any thread. */
    public void pointer(int x, int y, int mask) {
        if (!running || out == null) return;
        try {
            synchronized (this) {
                out.write(5); out.write(mask);
                writeShort(Math.max(0, Math.min(width - 1, x)));
                writeShort(Math.max(0, Math.min(height - 1, y)));
                out.flush();
            }
        } catch (IOException ignored) { }
    }

    public void key(int keysym, boolean down) {
        if (!running || out == null) return;
        try {
            synchronized (this) {
                out.write(4); out.write(down ? 1 : 0); out.write(0); out.write(0);
                writeInt(keysym);
                out.flush();
            }
        } catch (IOException ignored) { }
    }

    public void tapKey(int keysym) { key(keysym, true); key(keysym, false); }

    public static int keysymFor(int cp) {
        if (cp == '\n' || cp == '\r') return 0xff0d;
        if (cp == '\t') return 0xff09;
        if (cp == 8) return 0xff08;
        if ((cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff)) return cp;
        return 0x01000000 | cp;
    }

    private void loop() throws IOException {
        while (running) {
            int type = in.readUnsignedByte();
            switch (type) {
                case 0: {
                    in.readUnsignedByte();
                    int n = in.readUnsignedShort();
                    for (int i = 0; i < n; i++) rect();
                    requestUpdate(true);
                    break;
                }
                case 1: {
                    in.readUnsignedByte();
                    in.readUnsignedShort();
                    skip(6 * in.readUnsignedShort());
                    break;
                }
                case 2:
                    break;
                case 3: {
                    skip(3);
                    skip(in.readInt());
                    break;
                }
                default:
                    throw new RfbException(E_PROTOCOL, "unknown message " + type);
            }
        }
    }

    private void skip(int n) throws IOException {
        while (n > 0) {
            int k = in.read(buf, 0, Math.min(n, buf.length));
            if (k < 0) throw new IOException("eof");
            n -= k;
        }
    }

    private void rect() throws IOException {
        int x = in.readUnsignedShort(), y = in.readUnsignedShort(), w = in.readUnsignedShort(), h = in.readUnsignedShort();
        int enc = in.readInt();
        switch (enc) {
            case RAW: raw(x, y, w, h); break;
            case COPYRECT: copyRect(x, y, w, h); break;
            case HEXTILE: hextile(x, y, w, h); break;
            case ZRLE: zrle(x, y, w, h); break;
            case DESKTOP_SIZE:
                allocate(w, h);
                l.onResize(w, h);
                return;
            default:
                throw new RfbException(E_PROTOCOL, "unsupported encoding " + enc);
        }
        l.onUpdate(x, y, w, h);
    }

    private static int px(byte[] b, int o) {
        return 0xFF000000 | (b[o] & 0xff) | (b[o + 1] & 0xff) << 8 | (b[o + 2] & 0xff) << 16;
    }

    private int readPixel() throws IOException {
        in.readFully(buf, 0, 4);
        return px(buf, 0);
    }

    private void fill(int x, int y, int w, int h, int c) {
        int[] f = fb;
        int W = width;
        for (int r = 0; r < h; r++) {
            int o = (y + r) * W + x;
            java.util.Arrays.fill(f, o, o + w, c);
        }
    }

    private void raw(int x, int y, int w, int h) throws IOException {
        int[] f = fb;
        int W = width, row = w * 4;
        if (buf.length < row) buf = new byte[row];
        for (int r = 0; r < h; r++) {
            in.readFully(buf, 0, row);
            int o = (y + r) * W + x;
            for (int i = 0; i < w; i++) f[o + i] = px(buf, i * 4);
        }
    }

    private void copyRect(int x, int y, int w, int h) throws IOException {
        int sx = in.readUnsignedShort(), sy = in.readUnsignedShort();
        int[] f = fb;
        int W = width;
        int[] tmp = new int[w * h];
        for (int r = 0; r < h; r++) System.arraycopy(f, (sy + r) * W + sx, tmp, r * w, w);
        for (int r = 0; r < h; r++) System.arraycopy(tmp, r * w, f, (y + r) * W + x, w);
    }

    private void hextile(int x, int y, int w, int h) throws IOException {
        int bg = 0xFF000000, fg = 0xFFFFFFFF;
        for (int ty = y; ty < y + h; ty += 16) {
            int th = Math.min(16, y + h - ty);
            for (int tx = x; tx < x + w; tx += 16) {
                int tw = Math.min(16, x + w - tx);
                int s = in.readUnsignedByte();
                if ((s & 1) != 0) { raw(tx, ty, tw, th); continue; }
                if ((s & 2) != 0) bg = readPixel();
                fill(tx, ty, tw, th, bg);
                if ((s & 4) != 0) fg = readPixel();
                if ((s & 8) != 0) {
                    int n = in.readUnsignedByte();
                    boolean coloured = (s & 16) != 0;
                    for (int i = 0; i < n; i++) {
                        int c = coloured ? readPixel() : fg;
                        int xy = in.readUnsignedByte(), wh = in.readUnsignedByte();
                        fill(tx + (xy >> 4), ty + (xy & 15), (wh >> 4) + 1, (wh & 15) + 1, c);
                    }
                }
            }
        }
    }

    private void zrle(int x, int y, int w, int h) throws IOException {
        int len = in.readInt();
        byte[] comp = new byte[len];
        in.readFully(comp);
        zinf.setInput(comp);
        zlen = 0;
        zpos = 0;
        try {
            while (true) {
                if (zlen == zout.length) zout = java.util.Arrays.copyOf(zout, zout.length * 2);
                int k = zinf.inflate(zout, zlen, zout.length - zlen);
                zlen += k;
                if (k == 0 && (zinf.needsInput() || zinf.finished() || zinf.needsDictionary())) break;
            }
        } catch (DataFormatException e) {
            throw new RfbException(E_PROTOCOL, "zlib: " + e.getMessage());
        }
        int[] f = fb;
        int W = width;
        int[] pal = new int[128];
        for (int ty = y; ty < y + h; ty += 64) {
            int th = Math.min(64, y + h - ty);
            for (int tx = x; tx < x + w; tx += 64) {
                int tw = Math.min(64, x + w - tx);
                int s = zb();
                if (s == 0) {
                    for (int r = 0; r < th; r++) {
                        int o = (ty + r) * W + tx;
                        for (int i = 0; i < tw; i++) f[o + i] = cpix();
                    }
                } else if (s == 1) {
                    fill(tx, ty, tw, th, cpix());
                } else if (s <= 16) {
                    for (int i = 0; i < s; i++) pal[i] = cpix();
                    int bits = s == 2 ? 1 : s <= 4 ? 2 : 4, mask = (1 << bits) - 1;
                    for (int r = 0; r < th; r++) {
                        int o = (ty + r) * W + tx, b = 0, left = 0;
                        for (int i = 0; i < tw; i++) {
                            if (left == 0) { b = zb(); left = 8; }
                            left -= bits;
                            f[o + i] = pal[(b >> left) & mask];
                        }
                    }
                } else if (s == 128) {
                    int i = 0, total = tw * th;
                    while (i < total) {
                        int c = cpix(), run = runLen();
                        for (int k = 0; k < run && i < total; k++, i++) f[(ty + i / tw) * W + tx + i % tw] = c;
                    }
                } else if (s >= 130) {
                    int n = s - 128;
                    for (int i = 0; i < n; i++) pal[i] = cpix();
                    int i = 0, total = tw * th;
                    while (i < total) {
                        int idx = zb(), run = 1;
                        if ((idx & 128) != 0) { idx &= 127; run = runLen(); }
                        int c = pal[idx];
                        for (int k = 0; k < run && i < total; k++, i++) f[(ty + i / tw) * W + tx + i % tw] = c;
                    }
                } else {
                    throw new RfbException(E_PROTOCOL, "bad zrle subencoding " + s);
                }
            }
        }
    }

    private int zb() throws RfbException {
        if (zpos >= zlen) throw new RfbException(E_PROTOCOL, "zrle underflow");
        return zout[zpos++] & 0xff;
    }

    private int cpix() throws RfbException {
        if (zpos + 3 > zlen) throw new RfbException(E_PROTOCOL, "zrle underflow");
        int p = px(zout, zpos);
        zpos += 3;
        return p;
    }

    private int runLen() throws RfbException {
        int n = 1, b;
        do { b = zb(); n += b; } while (b == 255);
        return n;
    }
}
