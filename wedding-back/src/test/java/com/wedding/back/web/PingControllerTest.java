package com.wedding.back.web;

import com.wedding.back.common.DatabaseProbe;
import com.wedding.back.common.DatabaseStatus;
import com.wedding.back.common.GlobalExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 只验证 Web 层契约，不启动 Spring 容器、不连数据库。
 */
class PingControllerTest {

    private final DatabaseProbe databaseProbe = mock(DatabaseProbe.class);
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("test");
        PingController controller = new PingController(databaseProbe, environment, "wedding-back");
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void returnsOkWhenDatabaseIsUp() throws Exception {
        when(databaseProbe.probe()).thenReturn(new DatabaseStatus(true, "MySQL 8.0.43", 3, null));

        mockMvc.perform(get("/api/ping"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("ok"))
                .andExpect(jsonPath("$.data.app").value("wedding-back"))
                .andExpect(jsonPath("$.data.profile").value("test"))
                .andExpect(jsonPath("$.data.database.up").value(true))
                .andExpect(jsonPath("$.data.database.version").value("MySQL 8.0.43"));
    }

    @Test
    void returns503WhenDatabaseIsDown() throws Exception {
        when(databaseProbe.probe()).thenReturn(new DatabaseStatus(false, null, 12, "Connection refused"));

        mockMvc.perform(get("/api/ping"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value(503))
                .andExpect(jsonPath("$.data.database.up").value(false))
                .andExpect(jsonPath("$.data.database.error").value("Connection refused"));
    }
}
