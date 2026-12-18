package io.github.amsdams.iris;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.StringReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Properties;
import org.json.JSONException;
import org.json.JSONObject;

/** Public release metadata only; independent of Intel's WebView and session. */
record ReleaseUpdate(long versionCode, String versionName, String releaseUrl) {
    private static final String RELEASES_BASE = "https://github.com/amsdams/iris-intel/releases/";
    private static final String UPDATE_FILE = "iitc-iris-android-update.properties";
    static final String RELEASES_URL = RELEASES_BASE + "tag/latest";
    static final String METADATA_URL = RELEASES_BASE + "download/latest/" + UPDATE_FILE;
    private static final String POINTER_URL = "https://api.github.com/repos/amsdams/iris-intel/git/ref/tags/latest";
    private static final int MAX_BYTES = 4096;
    boolean isNewerThan(long installedCode) { return versionCode > installedCode; }

    static ReleaseUpdate fetch() throws IOException {
        String pointer = read(new URL(POINTER_URL), true);
        if (pointer != null) {
            try {
                JSONObject ref = new JSONObject(pointer);
                JSONObject object = ref.getJSONObject("object");
                if (!"refs/tags/latest".equals(ref.getString("ref")) || !"commit".equals(object.getString("type"))) {
                    throw new IOException("Invalid rolling release pointer");
                }
                String tag = snapshotTag(object.getString("sha"));
                String metadata = read(new URL(RELEASES_BASE + "download/" + tag + "/" + UPDATE_FILE), true);
                if (metadata != null) return parse(metadata, RELEASES_BASE + "tag/" + tag);
            } catch (JSONException error) {
                throw new IOException("Invalid rolling release pointer", error);
            }
        }
        // Installations predating commit releases can still read the compatibility asset.
        return fetch(new URL(METADATA_URL));
    }

    static String snapshotTag(String sha) throws IOException {
        if (!sha.matches("[a-f0-9]{40}")) throw new IOException("Invalid rolling release commit");
        return "iris-build-" + sha;
    }

    static ReleaseUpdate fetch(URL url) throws IOException {
        return parse(read(url, false));
    }

    private static String read(URL url, boolean allowMissing) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(10000);
        connection.setUseCaches(false);
        connection.setRequestProperty("Cache-Control", "no-cache");
        connection.setRequestProperty("User-Agent", "IRIS-Update-Check");
        try {
            int status = connection.getResponseCode();
            if (allowMissing && status == 404) return null;
            if (status != 200) throw new IOException("Release metadata unavailable");
            try (InputStream input = connection.getInputStream()) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buffer = new byte[1024];
                int length;
                while ((length = input.read(buffer)) != -1) {
                    if (bytes.size() + length > MAX_BYTES) throw new IOException("Release metadata too large");
                    bytes.write(buffer, 0, length);
                }
                return bytes.toString(StandardCharsets.UTF_8.name());
            }
        } finally { connection.disconnect(); }
    }

    static ReleaseUpdate parse(String text) throws IOException {
        return parse(text, RELEASES_URL);
    }

    private static ReleaseUpdate parse(String text, String releaseUrl) throws IOException {
        if (text.length() > MAX_BYTES) throw new IOException("Release metadata too large");
        Properties values = new Properties();
        try {
            values.load(new StringReader(text));
            String code = values.getProperty("versionCode", "");
            String name = values.getProperty("versionName", "");
            if (!"1".equals(values.getProperty("schema"))
                    || !"io.github.amsdams.iris".equals(values.getProperty("applicationId"))
                    || !code.matches("[1-9][0-9]{0,9}") || !name.matches("[0-9A-Za-z.+-]{1,100}")) {
                throw new IOException("Invalid release metadata");
            }
            long version = Long.parseLong(code);
            if (version > 2100000000L) throw new IOException("Invalid version code");
            return new ReleaseUpdate(version, name, releaseUrl);
        } catch (IllegalArgumentException error) {
            throw new IOException("Invalid release metadata", error);
        }
    }
}
