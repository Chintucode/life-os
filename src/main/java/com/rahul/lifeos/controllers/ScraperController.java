package com.rahul.lifeos.controllers;

import com.rahul.lifeos.models.ProductPreview;
import com.rahul.lifeos.services.ScrapperServices;
import org.springframework.web.bind.annotation.*;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/scrape")
public class ScraperController {

    private final ScrapperServices scrapperServices;

    public ScraperController(ScrapperServices scrapperServices) {
        this.scrapperServices = scrapperServices;
    }

    @PostMapping
    public ProductPreview scrapeUrl(@RequestBody java.util.Map<String, String> payload) {
        String url = payload.get("url");
        if (url == null || url.isEmpty()) {
            throw new RuntimeException("URL is required");
        }
        return scrapperServices.scrapeProduct(url);
    }

}
