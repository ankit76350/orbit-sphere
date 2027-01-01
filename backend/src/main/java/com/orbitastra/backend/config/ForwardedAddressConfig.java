package com.orbitastra.backend.config;

import org.apache.catalina.valves.RemoteIpValve;
import org.springframework.boot.tomcat.servlet.TomcatServletWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Reads the caller's real internet address when a proxy sits in front of the app.
 *
 * <p>The Vite dev servers (ports 1400 and 1500) and a load balancer in production all forward the
 * browser's request to this app. Without this, every request would seem to come from the proxy's own
 * address: {@code request.getRemoteAddr()} would say 127.0.0.1 for every browser in development, and
 * the load balancer's address for every school in production. The sign-up limit (identity #1, at
 * most 5 accounts an hour from one computer) and the address kept on every sign-in would then count
 * everybody as one computer.
 *
 * <p>Tomcat's {@link RemoteIpValve} swaps the address for the one in the proxy's
 * {@code X-Forwarded-For} header. It believes that header only when the request really came from a
 * proxy on a private network address (10.x, 172.16-31.x, 192.168.x, 127.x), which is where the dev
 * servers and a load balancer live. A header sent straight from the internet is ignored, so nobody
 * can dodge the limit by writing their own.
 *
 * <p>This is what {@code server.forward-headers-strategy=native} would do. It is in code because the
 * properties files hold secrets and are not in the repository, so a setting there would have to be
 * copied by hand onto every machine.
 */
@Configuration
public class ForwardedAddressConfig {

    @Bean
    WebServerFactoryCustomizer<TomcatServletWebServerFactory> forwardedAddress() {
        return factory -> {
            RemoteIpValve valve = new RemoteIpValve();
            valve.setRemoteIpHeader("X-Forwarded-For");
            valve.setProtocolHeader("X-Forwarded-Proto");
            factory.addEngineValves(valve);
        };
    }
}
