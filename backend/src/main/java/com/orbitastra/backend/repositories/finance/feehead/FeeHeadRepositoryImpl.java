package com.orbitastra.backend.repositories.finance.feehead;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;

import com.orbitastra.backend.dto.finance.feehead.request.FeeHeadSearchRequest;
import com.orbitastra.backend.models.finance.config.FeeHead;

import lombok.RequiredArgsConstructor;

/**
 * The custom read behind {@link FeeHeadRepositoryCustom}.
 *
 * <p>The name and the package matter: Spring Data finds this by {@code <Interface>Impl} in the
 * same package as the repository. Moved or renamed, the app still starts and fails only when
 * somebody calls it.
 */
@RequiredArgsConstructor
public class FeeHeadRepositoryImpl implements FeeHeadRepositoryCustom {

    private final MongoTemplate mongo;

    @Override
    public Page<FeeHead> search(String schoolId, FeeHeadSearchRequest request, Pageable pageable) {

        //! Step 1 - the filter: the school always, then whichever filters were sent
        List<Criteria> filters = new ArrayList<>();
        filters.add(Criteria.where("schoolId").is(schoolId));
        if (request.category() != null) {
            filters.add(Criteria.where("category").is(request.category()));
        }
        if (request.active() != null) {
            filters.add(Criteria.where("active").is(request.active()));
        }
        //! The search looks at both the name and the code, since a person remembers either. It is
        //! quoted first, so a typed "(" searches for that character instead of breaking the regex.
        if (request.search() != null && !request.search().isBlank()) {
            String needle = Pattern.quote(request.search().trim());
            filters.add(new Criteria().orOperator(
                    Criteria.where("name").regex(needle, "i"),
                    Criteria.where("headCode").regex(needle, "i")));
        }
        Criteria criteria = new Criteria().andOperator(filters.toArray(new Criteria[0]));

        //! Step 2 - how many match, with the same filter
        // TODO: count fee heads
        long total = mongo.count(new Query(criteria), FeeHead.class);

        //! Step 3 - one page of them, in the order asked for
        // TODO: search fee heads
        List<FeeHead> rows = mongo.find(new Query(criteria).with(pageable), FeeHead.class);

        return new PageImpl<>(rows, pageable, total);
    }
}
