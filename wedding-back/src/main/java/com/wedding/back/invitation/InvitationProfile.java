package com.wedding.back.invitation;

import java.time.LocalDateTime;

public record InvitationProfile(Summary summary, InvitationConfig config) {
    public record Summary(long id, String name, long version, boolean published, LocalDateTime updatedAt) {}

    public record Create(String name) {}

    public record Change(String name, long version, InvitationConfig config) {}
}
