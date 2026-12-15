package dev.ripple.projects;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.mvc.WebContentInterceptor;

@Configuration
public class ProjectWebConfiguration implements WebMvcConfigurer {
    private final String origin;

    public ProjectWebConfiguration(@Value("${ripple.frontend-origin}") String origin) {
        this.origin = origin;
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/projects/**").allowedOrigins(origin)
                .allowedMethods("GET", "POST").allowedHeaders("Authorization", "Content-Type", "Accept");
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        var cache = new WebContentInterceptor();
        cache.setCacheControl(CacheControl.noStore());
        registry.addInterceptor(cache).addPathPatterns("/api/projects/**");
    }
}
