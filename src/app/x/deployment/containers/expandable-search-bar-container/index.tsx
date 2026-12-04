import { useEffect, useMemo } from 'react';
import ExpandableSearchBar from '@/app/components/expandable-search-bar';
import { useTargetsTableStore } from '@/stores/targets-table-store';
import { debounce } from 'lodash-es';

export default function ExpandableSearchBarContainer() {
    const setSearchQuery = useTargetsTableStore((state) => state.setSearchQuery);
    const fetchTargets = useTargetsTableStore((state) => state.fetchTargets);
    const searchQuery = useTargetsTableStore((state) => state.searchQuery);

    const handleSearch = useMemo(
        () =>
            debounce((query: string) => {
                setSearchQuery(query);
                fetchTargets();
            }, 300),
        [setSearchQuery, fetchTargets]
    );

    useEffect(() => {
        return () => {
            handleSearch.cancel();
        };
    }, [handleSearch]);

    return <ExpandableSearchBar defaultValue={searchQuery} onSearchChange={handleSearch} />;
}
