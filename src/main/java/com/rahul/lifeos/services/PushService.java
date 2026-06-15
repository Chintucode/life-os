package com.rahul.lifeos.services;

import com.rahul.lifeos.models.PushSubscription;
import com.rahul.lifeos.repositories.PushSubscriptionRepository;
import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.Subscription;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.security.Security;
import java.util.List;

/** Thin wrapper around the web-push library: send a JSON payload to a user. */
@Service
public class PushService {

    static {
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
    }

    private final PushSubscriptionRepository subscriptions;
    private final nl.martijndwars.webpush.PushService client;

    public PushService(PushSubscriptionRepository subscriptions,
                       @Value("${push.vapid.public-key:}") String publicKey,
                       @Value("${push.vapid.private-key:}") String privateKey,
                       @Value("${push.vapid.subject:mailto:lifeos@local}") String subject) throws Exception {
        this.subscriptions = subscriptions;
        // VAPID keys are required to send Web Push. When absent (no env vars set —
        // the default for a fresh checkout), push is disabled instead of crashing
        // startup. Set VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY to enable it.
        if (publicKey == null || publicKey.isBlank() || privateKey == null || privateKey.isBlank()) {
            this.client = null;
            System.out.println("[PushService] VAPID keys not configured — Web Push disabled.");
        } else {
            this.client = new nl.martijndwars.webpush.PushService(publicKey, privateKey, subject);
        }
    }

    /** Sends to every device the user registered. Dead endpoints are pruned. */
    public void sendToUser(String username, String title, String body, String url) {
        if (client == null) return; // push disabled — no VAPID keys configured
        String payload = String.format(
                "{\"title\":%s,\"body\":%s,\"url\":%s}",
                json(title), json(body), json(url));
        List<PushSubscription> subs = subscriptions.findAllByUsername(username);
        for (PushSubscription s : subs) {
            try {
                Subscription sub = new Subscription(
                        s.getEndpoint(), new Subscription.Keys(s.getP256dh(), s.getAuth()));
                var response = client.send(new Notification(sub, payload));
                int code = response.getStatusLine().getStatusCode();
                if (code == 404 || code == 410) subscriptions.delete(s); // expired
            } catch (Exception e) {
                System.err.println("Push failed for " + username + ": " + e.getMessage());
            }
        }
    }

    private static String json(String s) {
        return "\"" + String.valueOf(s).replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }
}
