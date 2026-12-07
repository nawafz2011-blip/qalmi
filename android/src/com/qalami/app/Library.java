package com.qalami.app;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/** Notebooks and PDF books, kept in the app's private files: library.json plus docs/<id>/{doc.pdf,ink.json}. */
public class Library {
    final File root, index;

    Library(Context c) {
        root = new File(c.getFilesDir(), "docs");
        root.mkdirs();
        index = new File(c.getFilesDir(), "library.json");
    }

    static String read(File f) {
        if (!f.exists()) return null;
        try (InputStream in = new FileInputStream(f)) {
            byte[] b = new byte[(int) f.length()];
            int off = 0, n;
            while (off < b.length && (n = in.read(b, off, b.length - off)) > 0) off += n;
            return new String(b, 0, off, StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    /** Writes through a temp file so a crash never leaves half a file. */
    static boolean write(File f, String s) {
        File tmp = new File(f.getPath() + ".tmp");
        try (OutputStream out = new FileOutputStream(tmp)) {
            out.write(s.getBytes(StandardCharsets.UTF_8));
            out.flush();
            ((FileOutputStream) out).getFD().sync();
        } catch (Exception e) {
            return false;
        }
        return tmp.renameTo(f);
    }

    synchronized JSONArray all() {
        try { String s = read(index); return s == null ? new JSONArray() : new JSONArray(s); }
        catch (Exception e) { return new JSONArray(); }
    }

    synchronized void save(JSONArray a) { write(index, a.toString()); }

    synchronized JSONObject get(String id) {
        JSONArray a = all();
        for (int i = 0; i < a.length(); i++) if (id.equals(a.optJSONObject(i).optString("id"))) return a.optJSONObject(i);
        return null;
    }

    synchronized void update(String id, String key, Object value) {
        JSONArray a = all();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (id.equals(o.optString("id"))) {
                try { o.put(key, value); } catch (Exception ignored) { }
            }
        }
        save(a);
    }

    synchronized String add(String type, String title, String paper) {
        String id = UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        new File(root, id).mkdirs();
        JSONArray a = all();
        try {
            JSONObject o = new JSONObject();
            o.put("id", id);
            o.put("type", type);
            o.put("title", title);
            o.put("paper", paper);
            o.put("pages", 1);
            o.put("created", System.currentTimeMillis());
            o.put("opened", System.currentTimeMillis());
            JSONArray b = new JSONArray();
            b.put(o);
            for (int i = 0; i < a.length(); i++) b.put(a.get(i));
            save(b);
        } catch (Exception ignored) { }
        return id;
    }

    synchronized void remove(String id) {
        JSONArray a = all(), b = new JSONArray();
        for (int i = 0; i < a.length(); i++) if (!id.equals(a.optJSONObject(i).optString("id"))) b.put(a.optJSONObject(i));
        save(b);
        File d = new File(root, id);
        File[] fs = d.listFiles();
        if (fs != null) for (File f : fs) f.delete();
        d.delete();
    }

    File dir(String id) {
        if (!id.matches("[a-f0-9]{12}")) throw new IllegalArgumentException("bad id");
        return new File(root, id);
    }

    File pdf(String id) { return new File(dir(id), "doc.pdf"); }

    String loadInk(String id) {
        String s = read(new File(dir(id), "ink.json"));
        return s == null ? "{}" : s;
    }

    boolean saveInk(String id, String json) { return write(new File(dir(id), "ink.json"), json); }
}
