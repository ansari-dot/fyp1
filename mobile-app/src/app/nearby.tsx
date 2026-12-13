import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { apiClient } from '@/services/api/apiClient';
import { API_BASE_URL } from '@/services/api/apiConfig';
import { isValidCoordinates } from '@/services/location/locationService';
import { useLocationStore } from '@/services/location/locationStore';
import { Colors, Radius, Spacing, Typography } from '@/theme';

const resolveImageUrl = (raw?: string | null): string => {
  if (!raw) return '';
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
  const origin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  const path = raw.startsWith('/') ? raw : `/${raw}`;
  return `${origin}${path}`;
};

interface NearbyListItem {
  id: string;
  title: string;
  image: string;
  size: string;
  condition: string;
  distance?: string;
}

export default function NearbyScreen() {
  const router = useRouter();
  const latitude = useLocationStore((s) => s.latitude);
  const longitude = useLocationStore((s) => s.longitude);
  const locationName = useLocationStore((s) => s.locationName);
  const hasCoords = isValidCoordinates(latitude, longitude);

  const [items, setItems] = useState<NearbyListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadNearby = useCallback(
    async (refresh = false) => {
      if (!hasCoords) {
        setItems([]);
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }
      if (refresh) setIsRefreshing(true);
      else setIsLoading(true);
      try {
        const res = await apiClient.get<any[]>(
          `/items/nearby?lat=${latitude}&lng=${longitude}&radius=50&limit=50`
        );
        const list = Array.isArray(res) ? res : [];
        setItems(
          list.map((it) => {
            const rawImg =
              it.primaryImage ||
              it.images?.find((img: any) => img.isPrimary)?.url ||
              it.images?.[0]?.url ||
              '';
            return {
              id: String(it.id),
              title: String(it.title || 'Item'),
              image: resolveImageUrl(rawImg),
              size: String(it.size || 'M'),
              condition: String(it.condition || 'Good'),
              distance:
                typeof it.distanceKm === 'number'
                  ? `${it.distanceKm.toFixed(1)} km`
                  : undefined,
            };
          })
        );
      } catch {
        setItems([]);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [hasCoords, latitude, longitude]
  );

  useEffect(() => {
    void loadNearby();
  }, [loadNearby]);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={22} color={Colors.text} />
          </TouchableOpacity>
          <View style={styles.headerText}>
            <Text style={styles.title} numberOfLines={1}>
              {locationName ? `Nearby in ${locationName}` : 'Nearby Swaps'}
            </Text>
            <Text style={styles.subtitle}>{items.length} listings available</Text>
          </View>
        </View>

        {isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : items.length === 0 ? (
          <View style={styles.center}>
            <Ionicons name="location-outline" size={40} color={Colors.textSecondary} />
            <Text style={styles.emptyTitle}>No nearby listings found</Text>
            <Text style={styles.emptySubtitle}>
              {hasCoords
                ? 'There are no items listed in your city yet.'
                : 'Enable location to see items near you.'}
            </Text>
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            numColumns={2}
            columnWrapperStyle={styles.row}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => loadNearby(true)}
                tintColor={Colors.primary}
              />
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.card}
                activeOpacity={0.85}
                onPress={() => router.push({ pathname: '/item/[id]', params: { id: item.id } })}
              >
                <Image source={{ uri: item.image }} style={styles.cardImage} resizeMode="cover" />
                <View style={styles.cardBody}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.cardMeta} numberOfLines={1}>
                    Size {item.size} · {item.condition}
                  </Text>
                  {item.distance && <Text style={styles.cardDistance}>{item.distance} away</Text>}
                </View>
              </TouchableOpacity>
            )}
          />
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    backgroundColor: Colors.surface,
    gap: Spacing.md,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.cardSubtle,
  },
  headerText: { flex: 1 },
  title: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  subtitle: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  emptyTitle: {
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
    marginTop: Spacing.md,
  },
  emptySubtitle: {
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
  listContent: {
    padding: Spacing.lg,
    paddingBottom: 40,
  },
  row: {
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  card: {
    flex: 1,
    backgroundColor: Colors.card,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  cardImage: {
    width: '100%',
    height: 160,
    backgroundColor: Colors.cardSubtle,
  },
  cardBody: {
    padding: Spacing.sm + 2,
  },
  cardTitle: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
  },
  cardMeta: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  cardDistance: {
    fontSize: Typography.fontSize.xs,
    color: Colors.primary,
    fontWeight: Typography.fontWeight.medium,
    marginTop: 4,
  },
});
