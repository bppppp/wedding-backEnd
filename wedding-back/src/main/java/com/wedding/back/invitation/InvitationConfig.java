package com.wedding.back.invitation;

import java.util.List;
import java.util.Map;

public record InvitationConfig(Map<String, Map<String, Object>> sections,
                               Map<String, List<Item>> lists) {
    public record Item(String id, Map<String, String> fields, List<Pose> poses) {
        public Item(String id, Map<String, String> fields) {
            this(id, fields, null);
        }
    }

    public record Pose(String id, String image, String line) {
    }

    public record Versioned(long version, InvitationConfig config) {
    }
}
