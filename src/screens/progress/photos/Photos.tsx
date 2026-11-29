import { Screen } from '../../../ui/kit'
import PhotosTab from './PhotosTab'

/** Progress photos as their own screen, opened from Body and from More. */
export default function Photos() {
  return (
    <Screen back="/progress?tab=body" title="Fortschrittsfotos">
      <PhotosTab />
    </Screen>
  )
}
