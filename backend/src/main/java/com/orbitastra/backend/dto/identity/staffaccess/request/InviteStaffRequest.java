package com.orbitastra.backend.dto.identity.staffaccess.request;

import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

/**
 * Invites one staff member to use the school. Endpoint #12.
 *
 * <p>Only the roles are asked. The name, email and phone come from the staff record, so an admin
 * can never send an invite to an address the school has not written down for that person.
 */
public record InviteStaffRequest(

        /**
         * What they may do in this school: the roleKey of each role. Each one must be an active
         * role of this school. Sending the invite again replaces the roles.
         * Example: ["TEACHER"]
        */
        @NotEmpty @Size(max = 20) List<@NotBlank String> roleKeys) {
}
