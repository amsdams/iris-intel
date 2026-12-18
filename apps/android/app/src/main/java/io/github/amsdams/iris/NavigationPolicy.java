package io.github.amsdams.iris;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;

/** Exact HTTPS hosts used by the disposable embedded-login compatibility test. */
final class NavigationPolicy {
    static final String CHECK_FOR_UPDATES = "https://intel.ingress.com/__iris_android__/check-for-updates";
    private NavigationPolicy() {}

    static String host(String url) {
        try {
            URI uri = new URI(url);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getUserInfo() != null
                    || (uri.getPort() != -1 && uri.getPort() != 443)) return "";
            String host = uri.getHost();
            return host == null ? "" : host.toLowerCase(Locale.ROOT);
        } catch (URISyntaxException | NullPointerException ignored) {
            return "";
        }
    }

    static boolean isIntel(String url) {
        return "intel.ingress.com".equals(host(url));
    }

    static boolean mayCheckForUpdates(String source, String url, String method, boolean mainFrame,
                                      boolean gesture, boolean redirect) {
        return CHECK_FOR_UPDATES.equals(url) && "GET".equals(method) && isIntel(source)
                && mainFrame && gesture && !redirect;
    }

    /** Only user-activated coordinate links from Intel may launch a maps app. */
    static boolean mayOpenPortalLocation(String source, String url, boolean mainFrame, boolean gesture) {
        if (!isIntel(source) || !mainFrame || !gesture || url == null) return false;
        java.util.regex.Matcher match = java.util.regex.Pattern.compile(
                "^geo:(-?\\d+(?:\\.\\d+)?),(-?\\d+(?:\\.\\d+)?)$").matcher(url);
        if (!match.matches()) return false;
        return Math.abs(Double.parseDouble(match.group(1))) <= 90
                && Math.abs(Double.parseDouble(match.group(2))) <= 180;
    }

    static boolean isEmbedded(String url) {
        String host = host(url);
        return isIntel(url) || "login.ingress.com".equals(host) || "signin.nianticlabs.com".equals(host)
                || "signin.nianticspatial.com".equals(host) || GoogleAccountHosts.HOSTS.contains(host)
                || "accounts.youtube.com".equals(host);
    }
}
