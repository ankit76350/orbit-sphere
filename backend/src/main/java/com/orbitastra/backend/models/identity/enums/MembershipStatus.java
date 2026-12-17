package com.orbitastra.backend.models.identity.enums;

/**
 * Whether a person may use one school. It says nothing about their other schools, and nothing about
 * whether they can sign in at all — that is UserAccountStatus.
 */
public enum MembershipStatus {

    /** The school has invited them and they have not accepted yet. */
    INVITED,

    /** They may use this school. */
    ACTIVE,

    /** Stopped for now by the school's administrator, who can start it again. */
    SUSPENDED,

    /** Finished, usually because they left the school. Kept so old records still make sense. */
    ENDED
}
