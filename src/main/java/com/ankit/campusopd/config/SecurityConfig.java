package com.ankit.campusopd.config;

import com.ankit.campusopd.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import java.util.Arrays;
import java.util.List;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {
    private final JwtService jwtService;
    private final UserDirectory userDirectory;
    private final int authPerMinute;
    private final int registerPerMinute;
    private final String corsOrigins;

    public SecurityConfig(JwtService jwtService, UserDirectory userDirectory,
                          @Value("${app.ratelimit.auth-per-minute:40}") int authPerMinute,
                          @Value("${app.ratelimit.register-per-minute:10}") int registerPerMinute,
                          @Value("${app.cors.allowed-origins:}") String corsOrigins) {
        this.jwtService = jwtService;
        this.userDirectory = userDirectory;
        this.authPerMinute = authPerMinute;
        this.registerPerMinute = registerPerMinute;
        this.corsOrigins = corsOrigins == null ? "" : corsOrigins;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        JwtAuthFilter jwtAuthFilter = new JwtAuthFilter(jwtService, userDirectory);
        RateLimitFilter rateLimitFilter = new RateLimitFilter(authPerMinute, registerPerMinute);
        SecurityHeadersFilter headersFilter = new SecurityHeadersFilter();
        RequestSizeFilter sizeFilter = new RequestSizeFilter(32 * 1024);

        http
                .csrf(csrf -> csrf.disable())
                .cors(Customizer.withDefaults())
                .headers(h -> h.frameOptions(f -> f.sameOrigin()))
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((req, res, ex) -> json(res, 401, "Please sign in to continue."))
                        .accessDeniedHandler((req, res, ex) -> json(res, 403, "You don't have access to that.")))
                .authorizeHttpRequests(a -> {
                    a
                        .requestMatchers("/api/auth/login", "/api/auth/register", "/api/auth/verify-otp",
                                "/api/auth/resend-otp", "/api/auth/forgot", "/api/auth/reset",
                                "/api/auth/google", "/api/auth/config").permitAll()
                        .requestMatchers("/api/public/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/emergency").permitAll()
                        .requestMatchers("/api/emergency/track/**").permitAll()
                        .requestMatchers("/api/staff/**").hasRole("STAFF")
                        .requestMatchers("/api/**").authenticated()
                        .requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
                        .requestMatchers("/actuator/**").denyAll()
                        .requestMatchers(HttpMethod.GET, "/**").permitAll()
                        .requestMatchers(HttpMethod.HEAD, "/**").permitAll()
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .anyRequest().denyAll();
                })
                .addFilterBefore(headersFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(sizeFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(rateLimitFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    private static void json(jakarta.servlet.http.HttpServletResponse res, int status, String message)
            throws java.io.IOException {
        res.setStatus(status);
        res.setContentType(MediaType.APPLICATION_JSON_VALUE);
        res.setCharacterEncoding("UTF-8");
        res.getWriter().write("{\"status\":" + status + ",\"message\":\"" + message + "\"}");
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public UserDetailsService noBuiltInUsers() {
        return username -> {
            throw new UsernameNotFoundException("No built-in users");
        };
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        List<String> origins = Arrays.stream(corsOrigins.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
        if (!origins.isEmpty()) {
            CorsConfiguration c = new CorsConfiguration();
            c.setAllowedOrigins(origins);
            c.setAllowedMethods(List.of("GET", "POST", "DELETE", "OPTIONS"));
            c.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Track-Key"));
            c.setMaxAge(3600L);
            source.registerCorsConfiguration("/api/**", c);
        }
        return source;
    }
}
