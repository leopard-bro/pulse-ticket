package com.pulseticket.domain.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class VirtualTourAccessVO {

    private Long spotId;
    private String spotCode;
    private String spotName;
    private String sceneCode;
    private String sceneTitle;
    private String sceneSubtitle;
    /**
     * TICKET_HOLDER | ADMIN_PREVIEW
     */
    private String accessMode;
    private String ticketCode;
    private String visitorName;
    private LocalDate playDate;
    private String timeSlotLabel;
    /**
     * Reserved optional external GLB/GLTF model URL (null uses procedural Three.js architecture).
     */
    private String customModelUrl;
    private List<HotspotVO> hotspots;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class HotspotVO {
        private String id;
        private String title;
        private String subtitle;
        private String era;
        private String description;
        private double markerX;
        private double markerY;
        private double markerZ;
        private double standX;
        private double standZ;
        private double lookAtX;
        private double lookAtY;
        private double lookAtZ;
    }
}
