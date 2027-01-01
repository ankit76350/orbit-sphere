package com.orbitastra.backend.repositories.finance.feeinvoice;

import java.util.LinkedHashMap;
import java.util.Map;

import org.bson.Document;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.query.Criteria;

import com.orbitastra.backend.models.finance.billing.FeeInvoice;
import com.orbitastra.backend.models.finance.enums.FeeInvoiceStatus;

import lombok.RequiredArgsConstructor;

/**
 * The custom reads behind {@link FeeInvoiceRepositoryCustom}.
 *
 * <p>The name and the package matter: Spring Data finds this by {@code <Interface>Impl} in the
 * same package as the repository. Moved or renamed, the app still starts and fails only when
 * somebody calls it.
 */
@RequiredArgsConstructor
public class FeeInvoiceRepositoryImpl implements FeeInvoiceRepositoryCustom {

    private final MongoTemplate mongo;

    @Override
    public Map<Integer, Long> countByInstallment(String schoolId, String feeStructureDocsId) {
        //! Counted in the database, grouped by part, so a structure that has billed a thousand
        //! children does not load a thousand bills to say "1000".
        Aggregation pipeline = Aggregation.newAggregation(
                Aggregation.match(Criteria.where("schoolId").is(schoolId)
                        .and("feeStructureDocsId").is(feeStructureDocsId)
                        .and("status").ne(FeeInvoiceStatus.VOID.name())),
                Aggregation.group("installmentNo").count().as("bills"));
        // TODO: count fee invoices
        Map<Integer, Long> counts = new LinkedHashMap<>();
        for (Document row : mongo.aggregate(pipeline, FeeInvoice.class, Document.class).getMappedResults()) {
            Object part = row.get("_id");
            Object bills = row.get("bills");
            if (part instanceof Number partNo && bills instanceof Number count) {
                counts.put(partNo.intValue(), count.longValue());
            }
        }
        return counts;
    }
}
