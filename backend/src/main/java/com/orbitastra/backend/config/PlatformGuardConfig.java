package com.orbitastra.backend.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsUtils;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import com.orbitastra.backend.common.current.IdTokenCookie;
import com.orbitastra.backend.services.identity.AuthService;
import com.orbitastra.backend.services.identity.PlatformAuthService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;

/**
 * The platform guard: every /platform/** endpoint needs a signed-in platform user.
 *
 * <p><b>One guard, not a check in each controller.</b> A new platform endpoint is covered the day
 * it is written; nobody has to remember.
 *
 * <p>It runs {@link PlatformAuthService#me}, the same check as #18, which reads the account on every
 * request: turning {@code platformUser} off works on the next request. Its refusals (401
 * NOT_SIGNED_IN, 403 NOT_PLATFORM_USER) go through the usual error handler.
 *
 * <p>Not guarded: /platform/auth/** (#18 does its own check), and a browser's CORS preflight, which
 * never carries cookies.
 *
 * <p>It is always on. There is no setting to switch it off.
 */
@Configuration
@RequiredArgsConstructor
public class PlatformGuardConfig implements WebMvcConfigurer {

    private final PlatformAuthService platformAuthService;
    private final IdTokenCookie idToken;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                if (CorsUtils.isPreFlightRequest(request)) {
                    return true;
                }
                platformAuthService.me(idToken.claim(request, AuthService.ACCOUNT_CLAIM),
                        idToken.claim(request, AuthService.SESSION_CLAIM));
                return true;
            }
        }).addPathPatterns("/platform/**").excludePathPatterns("/platform/auth/**");
    }
}
