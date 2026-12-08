package com.wedding.back.web;

import com.wedding.back.common.ApiResponse;
import com.wedding.back.common.DatabaseProbe;
import com.wedding.back.common.DatabaseStatus;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.OffsetDateTime;

/**
 * 连通性自检接口。数据库不可用时返回 503，方便负载均衡/监控直接判断。
 */
@RestController
@RequestMapping("/api")
public class PingController {

    private final DatabaseProbe databaseProbe;
    private final Environment environment;
    private final String appName;

    public PingController(DatabaseProbe databaseProbe,
                          Environment environment,
                          @Value("${spring.application.name:wedding-back}") String appName) {
        this.databaseProbe = databaseProbe;
        this.environment = environment;
        this.appName = appName;
    }

    @GetMapping("/ping")
    public ResponseEntity<ApiResponse<PingResult>> ping() {
        DatabaseStatus database = databaseProbe.probe();
        PingResult result = new PingResult(appName, activeProfile(), OffsetDateTime.now(), database);

        if (!database.up()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(ApiResponse.fail(HttpStatus.SERVICE_UNAVAILABLE.value(), "数据库连接不可用", result));
        }
        return ResponseEntity.ok(ApiResponse.ok(result));
    }

    private String activeProfile() {
        String[] active = environment.getActiveProfiles();
        if (active.length > 0) {
            return String.join(",", active);
        }
        String[] defaults = environment.getDefaultProfiles();
        return defaults.length > 0 ? String.join(",", defaults) : "default";
    }
}
