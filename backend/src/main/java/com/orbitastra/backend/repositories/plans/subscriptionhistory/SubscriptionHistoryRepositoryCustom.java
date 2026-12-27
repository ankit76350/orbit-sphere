package com.orbitastra.backend.repositories.plans.subscriptionhistory;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import com.orbitastra.backend.dto.plans.subscription.request.SubscriptionHistorySearchRequest;
import com.orbitastra.backend.models.plans.SubscriptionHistory;

/**
 * The part of {@link SubscriptionHistoryRepository} that cannot be a derived query method.
 *
 * <p>#29's filters are each optional, so no method name could express it: a name per combination,
 * and none of them matching a request that sends no filters at all. The same reasoning, and the
 * same shape, as {@code SchoolSubscriptionRepositoryCustom}.
 *
 * <p><b>Reads only, and it must stay that way.</b> The collection is append-only — see the note
 * on {@link SubscriptionHistoryRepository} — so nothing here returns anything but rows.
 *
 * <p>Spring Data finds the implementation by name <b>and package</b>:
 * {@code SubscriptionHistoryRepositoryImpl}, beside this interface. Moving or renaming that class
 * still compiles and still starts, and fails only when somebody calls the method. So do not.
 */
public interface SubscriptionHistoryRepositoryCustom {

    /**
     * One subscription's trail, filtered, sorted and paged in the database.
     *
     * <p><b>{@code schoolId} and {@code schoolSubscriptionDocsId} are separate from the request on
     * purpose.</b> They are the boundary rather than filters: both are always applied, neither can
     * be omitted, and neither is something a caller sends as a parameter. Putting them in the
     * filter record would make them look optional.
     *
     * @param schoolId                 the tenant. Applied even though the subscription id alone is
     *                                 globally unique, so a bug in resolving the subscription
     *                                 cannot become one school reading another's audit trail.
     * @param schoolSubscriptionDocsId the subscription whose trail this is
     */
    Page<SubscriptionHistory> search(String schoolId, String schoolSubscriptionDocsId,
            SubscriptionHistorySearchRequest request, Pageable pageable);

    /**
     * The whole school's trail — every subscription it has ever had, in one list — filtered,
     * sorted and paged in the database. What {@code all} in #29's path asks for.
     *
     * <p><b>A separate method rather than a null subscription id on {@link #search}.</b> The
     * subscription id there is the boundary, and a boundary that widens when a caller passes null
     * is one bug away from answering one subscription's request with the school's every row. So
     * reading across subscriptions has to be asked for by name.
     *
     * <p>Only the tenant is applied. The index behind {@code search} is used for its
     * {@code schoolId} prefix alone, so the order is applied in memory — a school's whole trail is
     * tens of rows, not thousands, which is why no index was added for this.
     *
     * @param schoolId the tenant, applied always
     */
    Page<SubscriptionHistory> searchSchool(String schoolId, SubscriptionHistorySearchRequest request,
            Pageable pageable);
}
