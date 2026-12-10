import React from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { UploadedPhoto } from '../types/sell-swap.types';

interface PhotoUploadSectionProps {
  photos: UploadedPhoto[];
  onAddPhoto: () => void;
  onRemovePhoto: (id: string) => void;
  onSetCoverPhoto: (id: string) => void;
}

export const PhotoUploadSection: React.FC<PhotoUploadSectionProps> = ({
  photos,
  onAddPhoto,
  onRemovePhoto,
  onSetCoverPhoto,
}) => {
  if (photos.length === 0) {
    return (
      <TouchableOpacity
        onPress={onAddPhoto}
        style={styles.emptyCard}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Add photos to upload"
      >
        <View style={styles.iconContainer}>
          <Ionicons name="camera-outline" size={32} color={Colors.text} />
        </View>
        <Text style={styles.emptyTitle}>Add photos</Text>
        <Text style={styles.emptySubtitle}>Tap to upload up to 5 photos</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.photosWrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.photosScroll}
      >
        {photos.map((photo) => (
          <View key={photo.id} style={styles.photoTile}>
            <Image source={photo.source} style={styles.photoImage} resizeMode="cover" />

            {/* Cover Badge */}
            {photo.isPrimary ? (
              <View style={styles.coverBadge}>
                <Text style={styles.coverBadgeText}>Cover</Text>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => onSetCoverPhoto(photo.id)}
                style={styles.setCoverButton}
                activeOpacity={0.8}
              >
                <Text style={styles.setCoverText}>Set Cover</Text>
              </TouchableOpacity>
            )}

            {/* Remove (x) Button */}
            <TouchableOpacity
              onPress={() => onRemovePhoto(photo.id)}
              style={styles.removeButton}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close" size={14} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        ))}

        {/* Add More Tile if < 5 */}
        {photos.length < 5 && (
          <TouchableOpacity
            onPress={onAddPhoto}
            style={styles.addMoreTile}
            activeOpacity={0.8}
          >
            <Ionicons name="camera-outline" size={24} color={Colors.textMuted} />
            <Text style={styles.addMoreText}>+ Add photo</Text>
            <Text style={styles.addMoreSub}>{photos.length}/5</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  emptyCard: {
    height: 180,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderColor: '#D4CEBF',
    borderStyle: 'dashed',
    backgroundColor: '#F5F2EB', // Light warm neutral matching screenshot
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.sm,
  },
  iconContainer: {
    marginBottom: 8,
  },
  emptyTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginBottom: 3,
  },
  emptySubtitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: '#78716C',
  },
  photosWrapper: {
    marginVertical: Spacing.sm,
  },
  photosScroll: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 4,
  },
  photoTile: {
    width: 110,
    height: 130,
    borderRadius: Radius.md,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#EAE6DE',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  coverBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: '#2D4A3E',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.xs,
  },
  coverBadgeText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  setCoverButton: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.xs,
  },
  setCoverText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 10,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  removeButton: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addMoreTile: {
    width: 100,
    height: 130,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: '#D4CEBF',
    borderStyle: 'dashed',
    backgroundColor: '#F5F2EB',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addMoreText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: '600',
    color: Colors.text,
  },
  addMoreSub: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 10,
    color: Colors.textMuted,
  },
});
