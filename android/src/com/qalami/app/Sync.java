package com.qalami.app;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Sync two devices on the same Wi-Fi: one waits with a short code, the other types the code.
 * They swap everything; for each notebook or book the newer copy wins, nothing is deleted.
 */
public class Sync {
    static final int PORT = 47321;
    interface Out { void event(String js); }

    final Library lib; final File cache; final Out out;
    ServerSocket server;
    volatile String pin;

    Sync(Library lib, File cache, Out out) { this.lib = lib; this.cache = cache; this.out = out; }

    static String forceIp;   // tests only
    static String myIp() {
        if (forceIp != null) return forceIp;
        try {
            String best = null;
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses()))
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) {
                        if (ni.getName().startsWith("wlan")) return a.getHostAddress();
                        if (best == null) best = a.getHostAddress();
                    }
            }
            return best;
        } catch (Exception e) { return null; }
    }

    // ---------- the zip both sides send: library.json, local.json, docs/... with their real times ----------
    void writeZip(File f, String local) throws Exception { writeZip(f, local, null, false); }

    /** only: just that one notebook or book (sharing with a friend); none: nothing at all (receiving a share) */
    void writeZip(File f, String local, String only, boolean none) throws Exception {
        byte[] buf = new byte[1 << 16];
        JSONArray all = lib.all(), l = new JSONArray();
        if (only == null && !none) l = all;
        else if (only != null) for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.optJSONObject(i);
            if (o != null && only.equals(o.optString("id"))) { o = new JSONObject(o.toString()); o.remove("folder"); o.remove("locked"); o.put("opened", System.currentTimeMillis()); l.put(o); }
        }
        try (ZipOutputStream z = new ZipOutputStream(new BufferedOutputStream(new FileOutputStream(f), 1 << 16))) {
            z.setLevel(1);
            z.putNextEntry(new ZipEntry("library.json")); z.write(l.toString().getBytes("UTF-8")); z.closeEntry();
            z.putNextEntry(new ZipEntry("local.json")); z.write((local == null ? "{}" : local).getBytes("UTF-8")); z.closeEntry();
            if (only != null) addDir(z, new File(lib.root, only), "docs/" + only, buf);
            else if (!none) addDir(z, lib.root, "docs", buf);
        }
    }

    void addDir(ZipOutputStream z, File dir, String path, byte[] buf) throws Exception {
        File[] fs = dir.listFiles(); if (fs == null) return;
        for (File f : fs) {
            String p = path + "/" + f.getName();
            if (f.isDirectory()) { addDir(z, f, p, buf); continue; }
            if (f.getName().endsWith(".tmp")) continue;
            ZipEntry e = new ZipEntry(p); e.setTime(f.lastModified());
            z.putNextEntry(e);
            try (InputStream in = new FileInputStream(f)) { int n; while ((n = in.read(buf)) > 0) z.write(buf, 0, n); }
            z.closeEntry();
        }
    }

    /** take what is newer from the other device; returns the other side's local.json */
    String merge(File zip) throws Exception {
        String local = "{}", libJson = null;
        File base = lib.root.getCanonicalFile();
        Set<String> newer = new HashSet<>();
        byte[] buf = new byte[1 << 16];
        try (ZipInputStream z = new ZipInputStream(new BufferedInputStream(new FileInputStream(zip), 1 << 16))) {
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                String n = e.getName();
                if (e.isDirectory()) continue;
                if (n.equals("library.json") || n.equals("local.json")) {
                    java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
                    int k; while ((k = z.read(buf)) > 0) b.write(buf, 0, k);
                    if (n.equals("library.json")) libJson = b.toString("UTF-8"); else local = b.toString("UTF-8");
                    continue;
                }
                if (!n.startsWith("docs/")) continue;
                File f = new File(lib.root, n.substring(5)).getCanonicalFile();
                if (!f.getPath().startsWith(base.getPath() + File.separator)) continue;   // never outside our folder
                long t = e.getTime();
                if (f.exists() && t <= f.lastModified() + 3000) continue;              // ours is the same or newer
                f.getParentFile().mkdirs();
                File tmp = new File(f.getPath() + ".tmp");
                try (OutputStream o = new FileOutputStream(tmp)) { int k; while ((k = z.read(buf)) > 0) o.write(buf, 0, k); }
                tmp.renameTo(f);
                if (t > 0) f.setLastModified(t);
                String rel = n.substring(5); int sl = rel.indexOf('/'); if (sl > 0) newer.add(rel.substring(0, sl));
            }
        }
        if (libJson != null) {
            JSONArray from = new JSONArray(libJson), cur = lib.all();
            for (int i = 0; i < from.length(); i++) {
                JSONObject o = from.optJSONObject(i); if (o == null) continue;
                String id = o.optString("id"); if (id.isEmpty() || !new File(lib.root, id).isDirectory()) continue;
                int at = -1; for (int j = 0; j < cur.length(); j++) if (id.equals(cur.optJSONObject(j).optString("id"))) { at = j; break; }
                if (at < 0) cur.put(o); else if (newer.contains(id)) cur.put(at, o);
            }
            lib.save(cur);
        }
        return local;
    }

    static void send(DataOutputStream o, File f) throws Exception {
        o.writeLong(f.length());
        byte[] buf = new byte[1 << 16];
        try (InputStream in = new FileInputStream(f)) { int n; while ((n = in.read(buf)) > 0) o.write(buf, 0, n); }
        o.flush();
    }

    static void recv(DataInputStream in, File f) throws Exception {
        long len = in.readLong();
        if (len < 0 || len > (8L << 30)) throw new Exception("size");
        byte[] buf = new byte[1 << 16];
        try (OutputStream o = new FileOutputStream(f)) {
            while (len > 0) { int n = in.read(buf, 0, (int) Math.min(buf.length, len)); if (n < 0) throw new Exception("cut"); o.write(buf, 0, n); len -= n; }
        }
    }

    static String q(String s) { return JSONObject.quote(s); }

    // ---------- this device waits ----------
    synchronized String host(String local) { return host(local, null); }

    /** share: the id of one notebook to give to a friend (their library is not taken) */
    synchronized String host(String local, String share) {
        stop();
        String ip = myIp();
        if (ip == null) return null;
        pin = String.valueOf(1000 + new java.util.Random().nextInt(9000));
        final String myPin = pin;
        try { server = new ServerSocket(); server.setReuseAddress(true); server.bind(new InetSocketAddress(PORT)); server.setSoTimeout(5 * 60 * 1000); }
        catch (Exception e) { return null; }
        final ServerSocket ss = server;
        new Thread(() -> {
            try {
                while (true) {
                    try (Socket s = ss.accept()) {
                        s.setSoTimeout(60000);
                        DataInputStream in = new DataInputStream(new BufferedInputStream(s.getInputStream(), 1 << 16));
                        DataOutputStream o = new DataOutputStream(new BufferedOutputStream(s.getOutputStream(), 1 << 16));
                        String hello = in.readUTF();
                        if (!("QALAMI1 " + myPin).equals(hello)) { o.writeUTF("BADPIN"); o.flush(); continue; }
                        o.writeUTF(share == null ? "OK" : "SHARE"); o.flush();
                        out.event("'busy'");
                        File got = new File(cache, "sync-in.zip"), mine = new File(cache, "sync-out.zip");
                        recv(in, got);
                        writeZip(mine, local, share, false);
                        send(o, mine);
                        String theirs = share == null ? merge(got) : "{}";
                        got.delete(); mine.delete();
                        out.event(share == null ? "'done'," + q(theirs) : "'shared'");
                        break;
                    }
                }
            } catch (java.net.SocketTimeoutException e) { out.event("'error'," + q("انتهى الوقت وما اتصل جهاز. جرب مرة ثانية.")); }
            catch (Exception e) { if (!ss.isClosed()) out.event("'error'," + q("انقطع الاتصال. تأكد إن الجهازين على نفس الواي فاي.")); }
            finally { try { ss.close(); } catch (Exception ignored) { } }
        }, "sync-host").start();
        String last = ip.substring(ip.lastIndexOf('.') + 1);
        return "{\"code\":" + q(last + "-" + myPin) + "}";
    }

    synchronized void stop() { if (server != null) try { server.close(); } catch (Exception ignored) { } server = null; }

    // ---------- this device connects with the other one's code ----------
    void join(String code, String local) {
        new Thread(() -> {
            try {
                String[] p = code.trim().replace(' ', '-').replace('،', '-').split("-");
                String ip = myIp();
                if (p.length != 2 || ip == null) { out.event("'error'," + q(ip == null ? "هذا الجهاز مو على واي فاي" : "الرمز غلط. اكتبه زي ما يطلع في الجهاز الثاني (مثل 23-4821)")); return; }
                String peer = ip.substring(0, ip.lastIndexOf('.') + 1) + Integer.parseInt(p[0].replaceAll("\\D", ""));
                out.event("'busy'");
                try (Socket s = new Socket()) {
                    s.connect(new InetSocketAddress(peer, PORT), 8000);
                    s.setSoTimeout(120000);
                    DataInputStream in = new DataInputStream(new BufferedInputStream(s.getInputStream(), 1 << 16));
                    DataOutputStream o = new DataOutputStream(new BufferedOutputStream(s.getOutputStream(), 1 << 16));
                    o.writeUTF("QALAMI1 " + p[1].replaceAll("\\D", "")); o.flush();
                    String ans = in.readUTF();
                    boolean gift = "SHARE".equals(ans);   // the other device is giving us one notebook: send nothing of ours
                    if (!"OK".equals(ans) && !gift) { out.event("'error'," + q("الرمز غلط")); return; }
                    File mine = new File(cache, "sync-out.zip"), got = new File(cache, "sync-in.zip");
                    writeZip(mine, gift ? "{}" : local, null, gift);
                    send(o, mine);
                    recv(in, got);
                    String theirs = merge(got);
                    got.delete(); mine.delete();
                    out.event(gift ? "'got'," + q(theirs) : "'done'," + q(theirs));
                }
            } catch (java.net.ConnectException | java.net.SocketTimeoutException | java.net.NoRouteToHostException e) {
                out.event("'error'," + q("ما لقيت الجهاز الثاني. تأكد إنه فاتح «استقبل» وإن الجهازين على نفس الواي فاي."));
            } catch (Throwable e) {
                out.event("'error'," + q("انقطعت المزامنة. جرب مرة ثانية."));
            }
        }, "sync-join").start();
    }
}
