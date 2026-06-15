package com.rahul.lifeos.services;

// ✨ THIS IS THE MISSING LINE!
import com.rahul.lifeos.models.ProductPreview;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.select.Elements;
import org.springframework.stereotype.Service;

import java.net.URL;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class ScrapperServices {

    public ProductPreview scrapeProduct(String urlString) {
        ProductPreview preview = new ProductPreview();

        try {
            URL url = new URL(urlString);
            String domain = url.getHost().replace("www.", "");
            preview.setSite(domain);

            Document doc = Jsoup.connect(urlString)
                    .userAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")
                    .header("Accept-Language", "en-US,en;q=0.9")
                    .get();

            // 1. TITLE
            String title = doc.select("meta[property=og:title]").attr("content");
            if (title.isEmpty()) title = doc.title();
            preview.setName(title);

            // 2. IMAGE
            String imageUrl = doc.select("meta[property=og:image]").attr("content");
            preview.setImageUrl(imageUrl);

            // 3. PRICE (Your logic)
            String price = doc.select("meta[property=product:price:amount]").attr("content");
            if (price.isEmpty() || price.equals("0")) {
                String htmlSource = doc.html();
                if (domain.contains("myntra")) {
                    Matcher m = Pattern.compile("\"price\":(\\d+)").matcher(htmlSource);
                    if (m.find()) price = m.group(1);
                } else if (domain.contains("ajio")) {
                    Matcher m = Pattern.compile("\"offerPrice\":(\\d+)").matcher(htmlSource);
                    if (m.find()) price = m.group(1);
                }
            }

            if (price.isEmpty()) {
                Element priceEl = doc.select(".pdp-price, .price, .product-price, .a-price-whole").first();
                price = priceEl != null ? priceEl.text() : "";
            }

            if (!price.isEmpty()) {
                preview.setPrice(price.replaceAll("[^\\d]", ""));
            } else {
                preview.setPrice("0");
            }

        } catch (Exception e) {
            System.err.println("❌ Scraping failed: " + e.getMessage());
            preview.setName("Preview unavailable");
            preview.setPrice("0");
        }

        return preview;
    }
}