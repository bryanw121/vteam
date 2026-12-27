export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      ad_banners: {
        Row: {
          body: string | null
          created_at: string
          created_by: string | null
          display_order: number
          ends_at: string | null
          id: string
          image_url: string | null
          is_active: boolean
          link_url: string
          starts_at: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number
          ends_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          link_url: string
          starts_at?: string
          title: string
        }
        Update: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number
          ends_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          link_url?: string
          starts_at?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_banners_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_free_passes: {
        Row: {
          ad_free_until: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ad_free_until: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ad_free_until?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_free_passes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      alert_config: {
        Row: {
          email: string | null
          id: boolean
          ntfy_topic: string
          site_url: string
        }
        ComputedFields: never
        Insert: {
          email?: string | null
          id?: boolean
          ntfy_topic: string
          site_url?: string
        }
        Update: {
          email?: string | null
          id?: boolean
          ntfy_topic?: string
          site_url?: string
        }
        Relationships: []
      }
      alert_job_expectations: {
        Row: {
          expected_since: string
          jobname: string
          max_age_minutes: number
        }
        ComputedFields: never
        Insert: {
          expected_since?: string
          jobname: string
          max_age_minutes: number
        }
        Update: {
          expected_since?: string
          jobname?: string
          max_age_minutes?: number
        }
        Relationships: []
      }
      alert_state: {
        Row: {
          check_name: string
          detail: string | null
          fail_runs: number
          failing: boolean
          failing_since: string | null
          notified_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          check_name: string
          detail?: string | null
          fail_runs?: number
          failing?: boolean
          failing_since?: string | null
          notified_at?: string | null
          updated_at?: string
        }
        Update: {
          check_name?: string
          detail?: string | null
          fail_runs?: number
          failing?: boolean
          failing_since?: string | null
          notified_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      app_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      app_config: {
        Row: {
          message: string | null
          min_version: string
          platform: string
          store_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          message?: string | null
          min_version?: string
          platform: string
          store_url?: string | null
          updated_at?: string
        }
        Update: {
          message?: string | null
          min_version?: string
          platform?: string
          store_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      app_events: {
        Row: {
          anon_id: string | null
          app_version: string | null
          created_at: string
          id: number
          name: string
          platform: string | null
          props: NonNullable<Json>
          session_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          anon_id?: string | null
          app_version?: string | null
          created_at?: string
          id?: never
          name: string
          platform?: string | null
          props?: NonNullable<Json>
          session_id?: string | null
          user_id?: string | null
        }
        Update: {
          anon_id?: string | null
          app_version?: string | null
          created_at?: string
          id?: never
          name?: string
          platform?: string | null
          props?: NonNullable<Json>
          session_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      app_events_daily: {
        Row: {
          day: string
          events: number
          name: string
          people: number
          platform: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          day: string
          events: number
          name: string
          people: number
          platform?: string
          updated_at?: string
        }
        Update: {
          day?: string
          events?: number
          name?: string
          people?: number
          platform?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_events_hourly: {
        Row: {
          events: number
          hour: string
          name: string
          people: number
          platform: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          events: number
          hour: string
          name: string
          people: number
          platform?: string
          updated_at?: string
        }
        Update: {
          events?: number
          hour?: string
          name?: string
          people?: number
          platform?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_online_daily: {
        Row: {
          avg_online: number
          day: string
          peak: number
          peak_at: string | null
          samples: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avg_online?: number
          day: string
          peak: number
          peak_at?: string | null
          samples?: number
          updated_at?: string
        }
        Update: {
          avg_online?: number
          day?: string
          peak?: number
          peak_at?: string | null
          samples?: number
          updated_at?: string
        }
        Relationships: []
      }
      app_online_hourly: {
        Row: {
          avg_online: number
          hour: string
          peak: number
          samples: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avg_online?: number
          hour: string
          peak: number
          samples?: number
          updated_at?: string
        }
        Update: {
          avg_online?: number
          hour?: string
          peak?: number
          samples?: number
          updated_at?: string
        }
        Relationships: []
      }
      app_online_samples: {
        Row: {
          at: string
          by_platform: NonNullable<Json>
          online: number
          signed_in: number
        }
        ComputedFields: never
        Insert: {
          at: string
          by_platform?: NonNullable<Json>
          online: number
          signed_in: number
        }
        Update: {
          at?: string
          by_platform?: NonNullable<Json>
          online?: number
          signed_in?: number
        }
        Relationships: []
      }
      app_sessions: {
        Row: {
          anon_id: string
          app_version: string | null
          heartbeats: number
          id: string
          last_seen: string
          platform: string
          screen: string | null
          started_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          anon_id: string
          app_version?: string | null
          heartbeats?: number
          id: string
          last_seen?: string
          platform: string
          screen?: string | null
          started_at?: string
          user_id?: string | null
        }
        Update: {
          anon_id?: string
          app_version?: string | null
          heartbeats?: number
          id?: string
          last_seen?: string
          platform?: string
          screen?: string | null
          started_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      applied_migrations: {
        Row: {
          applied_at: string
          name: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          name: string
        }
        Update: {
          applied_at?: string
          name?: string
        }
        Relationships: []
      }
      badge_art: {
        Row: {
          badge_type: string
          generated_at: string
          generated_by: string | null
          image_url: string
          model: string
          prompt: string
          tier: number
        }
        ComputedFields: never
        Insert: {
          badge_type: string
          generated_at?: string
          generated_by?: string | null
          image_url: string
          model: string
          prompt: string
          tier: number
        }
        Update: {
          badge_type?: string
          generated_at?: string
          generated_by?: string | null
          image_url?: string
          model?: string
          prompt?: string
          tier?: number
        }
        Relationships: []
      }
      blocked_terms: {
        Row: {
          term: string
        }
        ComputedFields: never
        Insert: {
          term: string
        }
        Update: {
          term?: string
        }
        Relationships: []
      }
      chat_silences: {
        Row: {
          created_at: string
          silenced_user_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          silenced_user_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          silenced_user_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_silences_silenced_user_id_fkey"
            columns: ["silenced_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_silences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cheers: {
        Row: {
          cheer_type: string
          created_at: string
          event_id: string
          giver_id: string | null
          id: string
          receiver_id: string
        }
        ComputedFields: never
        Insert: {
          cheer_type: string
          created_at?: string
          event_id: string
          giver_id?: string | null
          id?: string
          receiver_id: string
        }
        Update: {
          cheer_type?: string
          created_at?: string
          event_id?: string
          giver_id?: string | null
          id?: string
          receiver_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kudos_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kudos_giver_id_fkey"
            columns: ["giver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kudos_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      club_members: {
        Row: {
          club_id: string
          game_alerts: boolean
          joined_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          game_alerts?: boolean
          joined_at?: string
          role?: string
          user_id: string
        }
        Update: {
          club_id?: string
          game_alerts?: boolean
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_members_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      club_poll_options: {
        Row: {
          id: string
          label: string
          position: number
          post_id: string
          starts_at: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          label: string
          position: number
          post_id: string
          starts_at?: string | null
        }
        Update: {
          id?: string
          label?: string
          position?: number
          post_id?: string
          starts_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "club_poll_options_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "club_polls"
            referencedColumns: ["post_id"]
          },
        ]
      }
      club_poll_votes: {
        Row: {
          created_at: string
          option_id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          option_id: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          option_id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_poll_votes_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "club_poll_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_poll_votes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "club_polls"
            referencedColumns: ["post_id"]
          },
          {
            foreignKeyName: "club_poll_votes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      club_polls: {
        Row: {
          closed_notified_at: string | null
          closes_at: string | null
          created_at: string
          event_id: string | null
          kind: string
          multi: boolean
          post_id: string
        }
        ComputedFields: never
        Insert: {
          closed_notified_at?: string | null
          closes_at?: string | null
          created_at?: string
          event_id?: string | null
          kind: string
          multi?: boolean
          post_id: string
        }
        Update: {
          closed_notified_at?: string | null
          closes_at?: string | null
          created_at?: string
          event_id?: string | null
          kind?: string
          multi?: boolean
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_polls_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_polls_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: true
            referencedRelation: "club_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      club_post_comments: {
        Row: {
          body: string
          club_post_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          club_post_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          body?: string
          club_post_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_post_comments_club_post_id_fkey"
            columns: ["club_post_id"]
            isOneToOne: false
            referencedRelation: "club_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_post_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      club_post_likes: {
        Row: {
          club_post_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_post_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          club_post_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_post_likes_club_post_id_fkey"
            columns: ["club_post_id"]
            isOneToOne: false
            referencedRelation: "club_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_post_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      club_posts: {
        Row: {
          body: string
          club_id: string
          created_at: string
          created_by: string
          id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          club_id: string
          created_at?: string
          created_by: string
          id?: string
        }
        Update: {
          body?: string
          club_id?: string
          created_at?: string
          created_by?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_posts_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          avatar_url: string | null
          color_layout: string
          colors: string[] | null
          cover_url: string | null
          created_at: string
          created_by: string
          description: string | null
          id: string
          latitude: number | null
          location_address: string | null
          location_name: string | null
          longitude: number | null
          major_city_id: string
          membership_type: string
          name: string
          place_id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          color_layout?: string
          colors?: string[] | null
          cover_url?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          latitude?: number | null
          location_address?: string | null
          location_name?: string | null
          longitude?: number | null
          major_city_id: string
          membership_type?: string
          name: string
          place_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          color_layout?: string
          colors?: string[] | null
          cover_url?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          latitude?: number | null
          location_address?: string | null
          location_name?: string | null
          longitude?: number | null
          major_city_id?: string
          membership_type?: string
          name?: string
          place_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clubs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clubs_major_city_id_fkey"
            columns: ["major_city_id"]
            isOneToOne: false
            referencedRelation: "major_cities"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_members: {
        Row: {
          conversation_id: string
          joined_at: string
          last_read_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          joined_at?: string
          last_read_at?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          joined_at?: string
          last_read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          club_id: string | null
          created_at: string
          id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string | null
          created_at?: string
          id?: string
          type: string
        }
        Update: {
          club_id?: string | null
          created_at?: string
          id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      event_attendee_denials: {
        Row: {
          created_at: string
          event_id: string
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          reason: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_attendee_denials_attendee_fkey"
            columns: ["event_id", "user_id"]
            isOneToOne: true
            referencedRelation: "event_attendees"
            referencedColumns: ["event_id", "user_id"]
          },
          {
            foreignKeyName: "event_attendee_denials_attendee_fkey"
            columns: ["event_id", "user_id"]
            isOneToOne: true
            referencedRelation: "event_attendees_attending"
            referencedColumns: ["event_id", "user_id"]
          },
          {
            foreignKeyName: "event_attendee_denials_attendee_fkey"
            columns: ["event_id", "user_id"]
            isOneToOne: true
            referencedRelation: "event_attendees_waitlisted"
            referencedColumns: ["event_id", "user_id"]
          },
        ]
      }
      event_attendees: {
        Row: {
          added_by: string | null
          denial_reason: string | null
          event_id: string
          joined_at: string | null
          joined_via: string | null
          late_at: string | null
          late_minutes: number | null
          no_show: boolean
          no_show_marked_at: string | null
          no_show_marked_by: string | null
          pass_hold_id: string | null
          status: string
          team_number: number | null
          team_pinned: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          denial_reason?: string | null
          event_id: string
          joined_at?: string | null
          joined_via?: string | null
          late_at?: string | null
          late_minutes?: number | null
          no_show?: boolean
          no_show_marked_at?: string | null
          no_show_marked_by?: string | null
          pass_hold_id?: string | null
          status?: string
          team_number?: number | null
          team_pinned?: boolean
          user_id: string
        }
        Update: {
          added_by?: string | null
          denial_reason?: string | null
          event_id?: string
          joined_at?: string | null
          joined_via?: string | null
          late_at?: string | null
          late_minutes?: number | null
          no_show?: boolean
          no_show_marked_at?: string | null
          no_show_marked_by?: string | null
          pass_hold_id?: string | null
          status?: string
          team_number?: number | null
          team_pinned?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_attendees_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_no_show_marked_by_fkey"
            columns: ["no_show_marked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_pass_hold_id_fkey"
            columns: ["pass_hold_id"]
            isOneToOne: false
            referencedRelation: "event_payment_holds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_bring_alert_log: {
        Row: {
          event_id: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          sent_at?: string
        }
        Update: {
          event_id?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_bring_alert_log_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_bring_claims: {
        Row: {
          created_at: string
          event_id: string
          item_id: string
          quantity: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          item_id: string
          quantity?: number
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          item_id?: string
          quantity?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_bring_claims_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_bring_claims_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "event_bring_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_bring_claims_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_bring_items: {
        Row: {
          created_at: string
          event_id: string
          id: string
          label: string
          position: number
          quantity: number
          required: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          label: string
          position?: number
          quantity?: number
          required?: boolean
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          label?: string
          position?: number
          quantity?: number
          required?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "event_bring_items_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_cohosts: {
        Row: {
          added_at: string
          added_by: string
          event_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by: string
          event_id: string
          user_id: string
        }
        Update: {
          added_at?: string
          added_by?: string
          event_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_cohosts_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_cohosts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_cohosts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_comments: {
        Row: {
          body: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          event_id: string
          id: string
          is_announcement: boolean
          mentions: string[]
          parent_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          event_id: string
          id?: string
          is_announcement?: boolean
          mentions?: string[]
          parent_id?: string | null
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          event_id?: string
          id?: string
          is_announcement?: boolean
          mentions?: string[]
          parent_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_comments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "event_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_court_queues: {
        Row: {
          courts: number
          ended_at: string | null
          event_id: string
          rule: string
          started_at: string
          state: NonNullable<Json>
          stay_max: number | null
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          courts: number
          ended_at?: string | null
          event_id: string
          rule?: string
          started_at?: string
          state: NonNullable<Json>
          stay_max?: number | null
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          courts?: number
          ended_at?: string | null
          event_id?: string
          rule?: string
          started_at?: string
          state?: NonNullable<Json>
          stay_max?: number | null
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "event_court_queues_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_court_queues_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_guests: {
        Row: {
          added_by: string
          event_id: string
          first_name: string
          id: string
          joined_at: string
          last_name: string
          pass_hold_id: string | null
          status: string
          team_number: number | null
          team_pinned: boolean
        }
        ComputedFields: never
        Insert: {
          added_by: string
          event_id: string
          first_name: string
          id?: string
          joined_at?: string
          last_name: string
          pass_hold_id?: string | null
          status?: string
          team_number?: number | null
          team_pinned?: boolean
        }
        Update: {
          added_by?: string
          event_id?: string
          first_name?: string
          id?: string
          joined_at?: string
          last_name?: string
          pass_hold_id?: string | null
          status?: string
          team_number?: number | null
          team_pinned?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "event_guests_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_guests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_guests_pass_hold_id_fkey"
            columns: ["pass_hold_id"]
            isOneToOne: false
            referencedRelation: "event_payment_holds"
            referencedColumns: ["id"]
          },
        ]
      }
      event_payment_holds: {
        Row: {
          alt_email: string | null
          event_id: string
          expires_at: string
          held_at: string
          id: string
          left_at: string | null
          line_item_id: string | null
          order_id: string | null
          paid_at: string | null
          paid_cents: number | null
          paid_with: string | null
          released_at: string | null
          reminded_at: string | null
          spots: number
          spots_reminded: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alt_email?: string | null
          event_id: string
          expires_at: string
          held_at?: string
          id?: string
          left_at?: string | null
          line_item_id?: string | null
          order_id?: string | null
          paid_at?: string | null
          paid_cents?: number | null
          paid_with?: string | null
          released_at?: string | null
          reminded_at?: string | null
          spots?: number
          spots_reminded?: number
          user_id: string
        }
        Update: {
          alt_email?: string | null
          event_id?: string
          expires_at?: string
          held_at?: string
          id?: string
          left_at?: string | null
          line_item_id?: string | null
          order_id?: string | null
          paid_at?: string | null
          paid_cents?: number | null
          paid_with?: string | null
          released_at?: string | null
          reminded_at?: string | null
          spots?: number
          spots_reminded?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_payment_holds_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_payment_holds_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_payment_links: {
        Row: {
          event_id: string
          price_cents: number
          product_id: string
          product_title: string
          product_url: string
          store_id: string
          updated_at: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          event_id: string
          price_cents: number
          product_id: string
          product_title: string
          product_url: string
          store_id: string
          updated_at?: string
          variant_id?: string | null
        }
        Update: {
          event_id?: string
          price_cents?: number
          product_id?: string
          product_title?: string
          product_url?: string
          store_id?: string
          updated_at?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_payment_links_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_payment_links_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "payment_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      event_payments: {
        Row: {
          event_id: string
          paid_at: string
          refunded_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          paid_at?: string
          refunded_at?: string | null
          user_id: string
        }
        Update: {
          event_id?: string
          paid_at?: string
          refunded_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_payments_event_id_user_id_fkey"
            columns: ["event_id", "user_id"]
            isOneToOne: true
            referencedRelation: "event_attendees"
            referencedColumns: ["event_id", "user_id"]
          },
          {
            foreignKeyName: "event_payments_event_id_user_id_fkey"
            columns: ["event_id", "user_id"]
            isOneToOne: true
            referencedRelation: "event_attendees_attending"
            referencedColumns: ["event_id", "user_id"]
          },
          {
            foreignKeyName: "event_payments_event_id_user_id_fkey"
            columns: ["event_id", "user_id"]
            isOneToOne: true
            referencedRelation: "event_attendees_waitlisted"
            referencedColumns: ["event_id", "user_id"]
          },
        ]
      }
      event_reminder_log: {
        Row: {
          event_id: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          sent_at?: string
          user_id: string
        }
        Update: {
          event_id?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_reminder_log_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_reminder_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_reminder_sent: {
        Row: {
          event_id: string
          lead_minutes: number
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          lead_minutes: number
          sent_at?: string
          user_id: string
        }
        Update: {
          event_id?: string
          lead_minutes?: number
          sent_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_reminder_sent_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_reminder_sent_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_tags: {
        Row: {
          event_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          tag_id: string
        }
        Update: {
          event_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_tags_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      event_team_passes: {
        Row: {
          event_id: string
          price_cents: number
          product_id: string
          product_title: string
          product_url: string
          spots: number
          store_id: string
          updated_at: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          event_id: string
          price_cents: number
          product_id: string
          product_title: string
          product_url: string
          spots: number
          store_id: string
          updated_at?: string
          variant_id?: string | null
        }
        Update: {
          event_id?: string
          price_cents?: number
          product_id?: string
          product_title?: string
          product_url?: string
          spots?: number
          store_id?: string
          updated_at?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_team_passes_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_team_passes_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "payment_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          cancelled_at: string | null
          club_id: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          duration_minutes: number
          event_date: string
          id: string
          latitude: number | null
          location: string | null
          longitude: number | null
          max_attendees: number | null
          price: number | null
          requires_approval: boolean
          skill_levels: string[]
          surface: string | null
          title: string
          venmo_handle: string | null
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          club_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          duration_minutes?: number
          event_date: string
          id?: string
          latitude?: number | null
          location?: string | null
          longitude?: number | null
          max_attendees?: number | null
          price?: number | null
          requires_approval?: boolean
          skill_levels?: string[]
          surface?: string | null
          title: string
          venmo_handle?: string | null
        }
        Update: {
          cancelled_at?: string | null
          club_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          duration_minutes?: number
          event_date?: string
          id?: string
          latitude?: number | null
          location?: string | null
          longitude?: number | null
          max_attendees?: number | null
          price?: number | null
          requires_approval?: boolean
          skill_levels?: string[]
          surface?: string | null
          title?: string
          venmo_handle?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      export_runs: {
        Row: {
          detail: string | null
          kind: string
          last_ok_at: string
        }
        ComputedFields: never
        Insert: {
          detail?: string | null
          kind: string
          last_ok_at: string
        }
        Update: {
          detail?: string | null
          kind?: string
          last_ok_at?: string
        }
        Relationships: []
      }
      external_programs: {
        Row: {
          address: string | null
          checked_at: string | null
          city: string | null
          divisions: NonNullable<Json>
          ends_on: string | null
          format: string | null
          id: string
          individual_price: string | null
          kind: string
          lat: number | null
          lng: number | null
          org: string
          price_changes_on: string | null
          price_note: string | null
          region: string | null
          registration_deadline: string | null
          registration_opens: string | null
          series: string | null
          signup_url: string | null
          source_id: string
          source_url: string | null
          starts_on: string | null
          state: string | null
          status: string | null
          surface: string | null
          team_price: string | null
          title: string
          updated_at: string
          venue: string | null
          waitlist_on: string | null
          weekdays: string[]
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          checked_at?: string | null
          city?: string | null
          divisions?: NonNullable<Json>
          ends_on?: string | null
          format?: string | null
          id: string
          individual_price?: string | null
          kind: string
          lat?: number | null
          lng?: number | null
          org: string
          price_changes_on?: string | null
          price_note?: string | null
          region?: string | null
          registration_deadline?: string | null
          registration_opens?: string | null
          series?: string | null
          signup_url?: string | null
          source_id: string
          source_url?: string | null
          starts_on?: string | null
          state?: string | null
          status?: string | null
          surface?: string | null
          team_price?: string | null
          title: string
          updated_at?: string
          venue?: string | null
          waitlist_on?: string | null
          weekdays?: string[]
        }
        Update: {
          address?: string | null
          checked_at?: string | null
          city?: string | null
          divisions?: NonNullable<Json>
          ends_on?: string | null
          format?: string | null
          id?: string
          individual_price?: string | null
          kind?: string
          lat?: number | null
          lng?: number | null
          org?: string
          price_changes_on?: string | null
          price_note?: string | null
          region?: string | null
          registration_deadline?: string | null
          registration_opens?: string | null
          series?: string | null
          signup_url?: string | null
          source_id?: string
          source_url?: string | null
          starts_on?: string | null
          state?: string | null
          status?: string | null
          surface?: string | null
          team_price?: string | null
          title?: string
          updated_at?: string
          venue?: string | null
          waitlist_on?: string | null
          weekdays?: string[]
        }
        Relationships: []
      }
      external_sessions: {
        Row: {
          canceled: boolean
          city: string | null
          ends_at: string | null
          id: string
          latitude: number | null
          level: string | null
          longitude: number | null
          note: string | null
          price: string | null
          region: string
          session_type: string | null
          signup_label: string | null
          signup_url: string | null
          source_id: string
          starts_at: string
          surface: string | null
          title: string
          updated_at: string
          venue: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          canceled?: boolean
          city?: string | null
          ends_at?: string | null
          id: string
          latitude?: number | null
          level?: string | null
          longitude?: number | null
          note?: string | null
          price?: string | null
          region?: string
          session_type?: string | null
          signup_label?: string | null
          signup_url?: string | null
          source_id: string
          starts_at: string
          surface?: string | null
          title: string
          updated_at?: string
          venue: string
          verified_at?: string | null
        }
        Update: {
          canceled?: boolean
          city?: string | null
          ends_at?: string | null
          id?: string
          latitude?: number | null
          level?: string | null
          longitude?: number | null
          note?: string | null
          price?: string | null
          region?: string
          session_type?: string | null
          signup_label?: string | null
          signup_url?: string | null
          source_id?: string
          starts_at?: string
          surface?: string | null
          title?: string
          updated_at?: string
          venue?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      feedback_submissions: {
        Row: {
          created_at: string
          description: string
          id: string
          kind: string
          priority: string
          repro_steps: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          kind: string
          priority: string
          repro_steps?: string | null
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          kind?: string
          priority?: string
          repro_steps?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friend_requests: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          responded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          responded_at?: string | null
          status?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          responded_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "friend_requests_addressee_id_fkey"
            columns: ["addressee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friend_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friendships: {
        Row: {
          created_at: string
          friend_id: string
          is_best_friend: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          friend_id: string
          is_best_friend?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          friend_id?: string
          is_best_friend?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "friendships_friend_id_fkey"
            columns: ["friend_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      game_alert_log: {
        Row: {
          event_id: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          sent_at?: string
          user_id: string
        }
        Update: {
          event_id?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_alert_log_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_alert_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      major_cities: {
        Row: {
          admin_region: string | null
          city_name: string
          country_code: string
          display_name: string
          id: string
        }
        ComputedFields: never
        Insert: {
          admin_region?: string | null
          city_name: string
          country_code?: string
          display_name: string
          id?: string
        }
        Update: {
          admin_region?: string | null
          city_name?: string
          country_code?: string
          display_name?: string
          id?: string
        }
        Relationships: []
      }
      message_reactions: {
        Row: {
          created_at: string
          emoji: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string | null
          conversation_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          event_id: string | null
          id: string
          image_url: string | null
          mentions: string[]
          reply_to_id: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          event_id?: string | null
          id?: string
          image_url?: string | null
          mentions?: string[]
          reply_to_id?: string | null
          sender_id: string
        }
        Update: {
          content?: string | null
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          event_id?: string | null
          id?: string
          image_url?: string | null
          mentions?: string[]
          reply_to_id?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      metrics_excluded_users: {
        Row: {
          added_at: string
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          reason?: string
          user_id: string
        }
        Update: {
          added_at?: string
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "metrics_excluded_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          data: NonNullable<Json>
          group_count: number
          group_key: string | null
          id: string
          last_activity_at: string
          notification_type: string
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          data?: NonNullable<Json>
          group_count?: number
          group_key?: string | null
          id?: string
          last_activity_at?: string
          notification_type: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          data?: NonNullable<Json>
          group_count?: number
          group_key?: string | null
          id?: string
          last_activity_at?: string
          notification_type?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_credit_days: {
        Row: {
          checked_at: string
          day: string
          expired: number
          given_free: number
          given_paid: number
          open_free: number
          open_paid: number
          open_value_cents: number
          payments: number
          payments_cents: number
          problems: NonNullable<Json>
          refunded: number
          refunds_cents: number
          store_id: string
          used: number
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          day: string
          expired: number
          given_free: number
          given_paid: number
          open_free: number
          open_paid: number
          open_value_cents: number
          payments: number
          payments_cents: number
          problems?: NonNullable<Json>
          refunded: number
          refunds_cents: number
          store_id: string
          used: number
        }
        Update: {
          checked_at?: string
          day?: string
          expired?: number
          given_free?: number
          given_paid?: number
          open_free?: number
          open_paid?: number
          open_value_cents?: number
          payments?: number
          payments_cents?: number
          problems?: NonNullable<Json>
          refunded?: number
          refunds_cents?: number
          store_id?: string
          used?: number
        }
        Relationships: [
          {
            foreignKeyName: "payment_credit_days_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "payment_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_credits: {
        Row: {
          created_at: string
          earned_id: string | null
          event_id: string | null
          expires_at: string | null
          given_by: string | null
          id: string
          reason: string
          reminded_days: number | null
          spots: number
          store_id: string
          user_id: string
          value_cents: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          earned_id?: string | null
          event_id?: string | null
          expires_at?: string | null
          given_by?: string | null
          id?: string
          reason: string
          reminded_days?: number | null
          spots: number
          store_id: string
          user_id: string
          value_cents?: number | null
        }
        Update: {
          created_at?: string
          earned_id?: string | null
          event_id?: string | null
          expires_at?: string | null
          given_by?: string | null
          id?: string
          reason?: string
          reminded_days?: number | null
          spots?: number
          store_id?: string
          user_id?: string
          value_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_credits_earned_id_fkey"
            columns: ["earned_id"]
            isOneToOne: false
            referencedRelation: "payment_credits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_credits_earned_id_fkey"
            columns: ["earned_id"]
            isOneToOne: false
            referencedRelation: "payment_credits_open"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_credits_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_credits_given_by_fkey"
            columns: ["given_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_credits_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "payment_stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_credits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_order_items: {
        Row: {
          amount_cents: number | null
          created_at: string
          email: string | null
          event_id: string | null
          hold_id: string | null
          line_item_id: string
          order_id: string
          order_number: string | null
          product_id: string | null
          reason: string | null
          refunded_at: string | null
          refunded_cents: number | null
          spots: number | null
          status: string
          store_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          created_at?: string
          email?: string | null
          event_id?: string | null
          hold_id?: string | null
          line_item_id: string
          order_id: string
          order_number?: string | null
          product_id?: string | null
          reason?: string | null
          refunded_at?: string | null
          refunded_cents?: number | null
          spots?: number | null
          status: string
          store_id: string
          user_id?: string | null
        }
        Update: {
          amount_cents?: number | null
          created_at?: string
          email?: string | null
          event_id?: string | null
          hold_id?: string | null
          line_item_id?: string
          order_id?: string
          order_number?: string | null
          product_id?: string | null
          reason?: string | null
          refunded_at?: string | null
          refunded_cents?: number | null
          spots?: number | null
          status?: string
          store_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_order_items_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_order_items_hold_id_fkey"
            columns: ["hold_id"]
            isOneToOne: false
            referencedRelation: "event_payment_holds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_order_items_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "payment_stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_order_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_refund_requests: {
        Row: {
          amount_cents: number
          created_at: string
          event_id: string | null
          event_title: string
          id: string
          late: boolean
          order_id: string | null
          order_number: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          store_id: string
          tournament: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          event_id?: string | null
          event_title: string
          id?: string
          late: boolean
          order_id?: string | null
          order_number?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          store_id: string
          tournament?: boolean
          user_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          event_id?: string | null
          event_title?: string
          id?: string
          late?: boolean
          order_id?: string | null
          order_number?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          store_id?: string
          tournament?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_refund_requests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_refund_requests_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_refund_requests_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "payment_stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_refund_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_stores: {
        Row: {
          can_read_refunds: boolean
          club_id: string | null
          created_at: string
          defaults: NonNullable<Json>
          domain: string | null
          id: string
          key_secret_id: string | null
          last_synced_at: string | null
          name: string
          owner_id: string
          provider: string
          refunds_checked_at: string | null
          removed_at: string | null
        }
        ComputedFields: never
        Insert: {
          can_read_refunds?: boolean
          club_id?: string | null
          created_at?: string
          defaults?: NonNullable<Json>
          domain?: string | null
          id?: string
          key_secret_id?: string | null
          last_synced_at?: string | null
          name: string
          owner_id: string
          provider?: string
          refunds_checked_at?: string | null
          removed_at?: string | null
        }
        Update: {
          can_read_refunds?: boolean
          club_id?: string | null
          created_at?: string
          defaults?: NonNullable<Json>
          domain?: string | null
          id?: string
          key_secret_id?: string | null
          last_synced_at?: string | null
          name?: string
          owner_id?: string
          provider?: string
          refunds_checked_at?: string | null
          removed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_stores_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_stores_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      point_balances: {
        Row: {
          balance: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "point_balances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      point_events: {
        Row: {
          amount: number
          created_at: string
          event_id: string | null
          id: number
          reason: string
          tournament_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          event_id?: string | null
          id?: never
          reason: string
          tournament_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          event_id?: string | null
          id?: never
          reason?: string
          tournament_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "point_events_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_events_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string | null
          first_name: string | null
          id: string
          is_admin: boolean
          last_name: string | null
          notification_prefs: NonNullable<Json>
          position: string[] | null
          selected_border: string | null
          selected_card_bg: string | null
          skill_level: string | null
          terms_accepted_at: string | null
          terms_version: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          first_name?: string | null
          id: string
          is_admin?: boolean
          last_name?: string | null
          notification_prefs?: NonNullable<Json>
          position?: string[] | null
          selected_border?: string | null
          selected_card_bg?: string | null
          skill_level?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          first_name?: string | null
          id?: string
          is_admin?: boolean
          last_name?: string | null
          notification_prefs?: NonNullable<Json>
          position?: string[] | null
          selected_border?: string | null
          selected_card_bg?: string | null
          skill_level?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          username?: string | null
        }
        Relationships: []
      }
      program_free_agents: {
        Row: {
          created_at: string
          expires_on: string
          id: string
          note: string | null
          positions: string[]
          program_id: string
          program_title: string
          updated_at: string
          user_id: string
          want: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_on?: string
          id?: string
          note?: string | null
          positions?: string[]
          program_id: string
          program_title?: string
          updated_at?: string
          user_id?: string
          want?: string
        }
        Update: {
          created_at?: string
          expires_on?: string
          id?: string
          note?: string | null
          positions?: string[]
          program_id?: string
          program_title?: string
          updated_at?: string
          user_id?: string
          want?: string
        }
        Relationships: [
          {
            foreignKeyName: "program_free_agents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_receipts: {
        Row: {
          created_at: string
          ticket_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ticket_id: string
          token: string
        }
        Update: {
          created_at?: string
          ticket_id?: string
          token?: string
        }
        Relationships: []
      }
      push_tokens: {
        Row: {
          platform: string
          token: string
          updated_at: string
          user_id: string
          web_keys: Json | null
        }
        ComputedFields: never
        Insert: {
          platform: string
          token: string
          updated_at?: string
          user_id: string
          web_keys?: Json | null
        }
        Update: {
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
          web_keys?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          hits: number
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          hits?: number
          key: string
          window_start?: string
        }
        Update: {
          hits?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      schema_fingerprint_cache: {
        Row: {
          computed_at: string
          id: boolean
          ledger_key: string
          map: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          computed_at: string
          id?: boolean
          ledger_key: string
          map: NonNullable<Json>
        }
        Update: {
          computed_at?: string
          id?: boolean
          ledger_key?: string
          map?: NonNullable<Json>
        }
        Relationships: []
      }
      search_terms: {
        Row: {
          created_at: string
          day: string
          device: string
          id: number
          region: string | null
          results: string
          scope: string
          term: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day?: string
          device: string
          id?: never
          region?: string | null
          results: string
          scope?: string
          term: string
        }
        Update: {
          created_at?: string
          day?: string
          device?: string
          id?: never
          region?: string | null
          results?: string
          scope?: string
          term?: string
        }
        Relationships: []
      }
      sponsored_events: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string | null
          event_id: string
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          event_id: string
          starts_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          event_id?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sponsored_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sponsored_events_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          category: string
          created_at: string | null
          display_order: number
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string | null
          display_order?: number
          id?: string
          name: string
        }
        Update: {
          category?: string
          created_at?: string | null
          display_order?: number
          id?: string
          name?: string
        }
        Relationships: []
      }
      tournament_clubs: {
        Row: {
          club_id: string
          created_at: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          tournament_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_clubs_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_clubs_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_comments: {
        Row: {
          body: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          is_announcement: boolean
          mentions: string[]
          parent_id: string | null
          tournament_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          is_announcement?: boolean
          mentions?: string[]
          parent_id?: string | null
          tournament_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          is_announcement?: boolean
          mentions?: string[]
          parent_id?: string | null
          tournament_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "tournament_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_comments_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_days: {
        Row: {
          created_at: string
          display_order: number
          id: string
          stage: string
          starts_at: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order: number
          id?: string
          stage?: string
          starts_at: string
          tournament_id: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          stage?: string
          starts_at?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_days_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_divisions: {
        Row: {
          bracket_type: string
          created_at: string
          display_order: number
          fill_by: string
          from_place: number
          id: string
          name: string
          third_place_match: boolean
          to_place: number
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          bracket_type?: string
          created_at?: string
          display_order: number
          fill_by?: string
          from_place: number
          id?: string
          name: string
          third_place_match?: boolean
          to_place: number
          tournament_id: string
        }
        Update: {
          bracket_type?: string
          created_at?: string
          display_order?: number
          fill_by?: string
          from_place?: number
          id?: string
          name?: string
          third_place_match?: boolean
          to_place?: number
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_divisions_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_matches: {
        Row: {
          bracket_round_name: string | null
          court: string | null
          created_at: string
          division_id: string | null
          id: string
          is_losers_bracket: boolean
          match_number: number
          pool_id: string | null
          ref_team_id: string | null
          round: number
          scheduled_at: string | null
          stage: string
          status: string
          team_a_id: string | null
          team_b_id: string | null
          tournament_id: string
          winner_id: string | null
        }
        ComputedFields: never
        Insert: {
          bracket_round_name?: string | null
          court?: string | null
          created_at?: string
          division_id?: string | null
          id?: string
          is_losers_bracket?: boolean
          match_number: number
          pool_id?: string | null
          ref_team_id?: string | null
          round: number
          scheduled_at?: string | null
          stage: string
          status?: string
          team_a_id?: string | null
          team_b_id?: string | null
          tournament_id: string
          winner_id?: string | null
        }
        Update: {
          bracket_round_name?: string | null
          court?: string | null
          created_at?: string
          division_id?: string | null
          id?: string
          is_losers_bracket?: boolean
          match_number?: number
          pool_id?: string | null
          ref_team_id?: string | null
          round?: number
          scheduled_at?: string | null
          stage?: string
          status?: string
          team_a_id?: string | null
          team_b_id?: string | null
          tournament_id?: string
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_matches_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "tournament_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "tournament_pools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_ref_team_id_fkey"
            columns: ["ref_team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_team_a_id_fkey"
            columns: ["team_a_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_team_b_id_fkey"
            columns: ["team_b_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_pool_teams: {
        Row: {
          pool_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          pool_id: string
          team_id: string
        }
        Update: {
          pool_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_pool_teams_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "tournament_pools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_pool_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_pools: {
        Row: {
          display_order: number
          id: string
          name: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          display_order?: number
          id?: string
          name: string
          tournament_id: string
        }
        Update: {
          display_order?: number
          id?: string
          name?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_pools_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_prizes: {
        Row: {
          amount: string | null
          created_at: string
          description: string
          display_order: number
          id: string
          place_label: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: string | null
          created_at?: string
          description: string
          display_order?: number
          id?: string
          place_label: string
          tournament_id: string
        }
        Update: {
          amount?: string | null
          created_at?: string
          description?: string
          display_order?: number
          id?: string
          place_label?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_prizes_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_public_snapshots: {
        Row: {
          built_at: string
          payload: NonNullable<Json>
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          built_at?: string
          payload: NonNullable<Json>
          tournament_id: string
        }
        Update: {
          built_at?: string
          payload?: NonNullable<Json>
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_public_snapshots_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: true
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_rules: {
        Row: {
          deciding_set_score: number
          phase_rules: NonNullable<Json>
          point_cap: number | null
          pool_sets_played: number | null
          sets_to_win: number
          starting_score: number
          third_place_match: boolean
          tiebreakers: string[]
          tournament_id: string
          win_by_margin: number
          winning_score: number
        }
        ComputedFields: never
        Insert: {
          deciding_set_score?: number
          phase_rules?: NonNullable<Json>
          point_cap?: number | null
          pool_sets_played?: number | null
          sets_to_win?: number
          starting_score?: number
          third_place_match?: boolean
          tiebreakers?: string[]
          tournament_id: string
          win_by_margin?: number
          winning_score?: number
        }
        Update: {
          deciding_set_score?: number
          phase_rules?: NonNullable<Json>
          point_cap?: number | null
          pool_sets_played?: number | null
          sets_to_win?: number
          starting_score?: number
          third_place_match?: boolean
          tiebreakers?: string[]
          tournament_id?: string
          win_by_margin?: number
          winning_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "tournament_rules_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: true
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_sets: {
        Row: {
          completed_at: string | null
          id: string
          match_id: string
          set_number: number
          team_a_score: number
          team_b_score: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          id?: string
          match_id: string
          set_number: number
          team_a_score?: number
          team_b_score?: number
        }
        Update: {
          completed_at?: string | null
          id?: string
          match_id?: string
          set_number?: number
          team_a_score?: number
          team_b_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "tournament_sets_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "tournament_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_team_invitations: {
        Row: {
          created_at: string
          id: string
          invitee_id: string
          inviter_id: string
          status: string
          team_id: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invitee_id: string
          inviter_id: string
          status?: string
          team_id: string
          tournament_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invitee_id?: string
          inviter_id?: string
          status?: string
          team_id?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_team_invitations_invitee_id_fkey"
            columns: ["invitee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_team_invitations_inviter_id_fkey"
            columns: ["inviter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_team_invitations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_team_invitations_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_team_join_requests: {
        Row: {
          created_at: string
          id: string
          requester_id: string
          status: string
          team_id: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          requester_id: string
          status?: string
          team_id: string
          tournament_id: string
        }
        Update: {
          created_at?: string
          id?: string
          requester_id?: string
          status?: string
          team_id?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_team_join_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_team_join_requests_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_team_join_requests_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_team_members: {
        Row: {
          id: string
          is_captain: boolean
          joined_at: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          is_captain?: boolean
          joined_at?: string
          team_id: string
          user_id: string
        }
        Update: {
          id?: string
          is_captain?: boolean
          joined_at?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_team_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_teams: {
        Row: {
          captain_user_id: string | null
          created_at: string
          id: string
          is_approved: boolean
          is_locked: boolean
          is_paid: boolean
          name: string
          seed: number | null
          status: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          captain_user_id?: string | null
          created_at?: string
          id?: string
          is_approved?: boolean
          is_locked?: boolean
          is_paid?: boolean
          name: string
          seed?: number | null
          status?: string
          tournament_id: string
        }
        Update: {
          captain_user_id?: string | null
          created_at?: string
          id?: string
          is_approved?: boolean
          is_locked?: boolean
          is_paid?: boolean
          name?: string
          seed?: number | null
          status?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_teams_captain_user_id_fkey"
            columns: ["captain_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_teams_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_trophies: {
        Row: {
          awarded_at: string
          division_id: string | null
          division_name: string | null
          id: string
          place: number
          team_id: string | null
          team_name: string
          tournament_date: string
          tournament_id: string
          tournament_title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          awarded_at?: string
          division_id?: string | null
          division_name?: string | null
          id?: string
          place: number
          team_id?: string | null
          team_name: string
          tournament_date: string
          tournament_id: string
          tournament_title: string
          user_id: string
        }
        Update: {
          awarded_at?: string
          division_id?: string | null
          division_name?: string | null
          id?: string
          place?: number
          team_id?: string | null
          team_name?: string
          tournament_date?: string
          tournament_id?: string
          tournament_title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_trophies_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "tournament_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_trophies_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_trophies_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_trophies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments: {
        Row: {
          bracket_type: string | null
          break_duration_minutes: number
          cancelled_at: string | null
          club_id: string | null
          created_at: string
          created_by: string
          description: string | null
          format: string
          has_refs: boolean
          house_rule: string | null
          id: string
          location: string | null
          match_duration_minutes: number
          max_roster_size: number
          max_teams: number | null
          min_roster_size: number
          num_courts: number
          pool_matches_per_team: number | null
          price: number
          published_at: string | null
          registration_deadline: string | null
          schedule_generated_at: string | null
          schedule_published: boolean
          skill_levels: string[]
          start_date: string
          status: string
          team_mode: string
          team_pins: NonNullable<Json>
          team_size: number | null
          teams_advance_per_pool: number
          title: string
          venmo_handle: string | null
          warmup_minutes: number
        }
        ComputedFields: never
        Insert: {
          bracket_type?: string | null
          break_duration_minutes?: number
          cancelled_at?: string | null
          club_id?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          format: string
          has_refs?: boolean
          house_rule?: string | null
          id?: string
          location?: string | null
          match_duration_minutes?: number
          max_roster_size?: number
          max_teams?: number | null
          min_roster_size?: number
          num_courts?: number
          pool_matches_per_team?: number | null
          price?: number
          published_at?: string | null
          registration_deadline?: string | null
          schedule_generated_at?: string | null
          schedule_published?: boolean
          skill_levels?: string[]
          start_date: string
          status?: string
          team_mode?: string
          team_pins?: NonNullable<Json>
          team_size?: number | null
          teams_advance_per_pool?: number
          title: string
          venmo_handle?: string | null
          warmup_minutes?: number
        }
        Update: {
          bracket_type?: string | null
          break_duration_minutes?: number
          cancelled_at?: string | null
          club_id?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          format?: string
          has_refs?: boolean
          house_rule?: string | null
          id?: string
          location?: string | null
          match_duration_minutes?: number
          max_roster_size?: number
          max_teams?: number | null
          min_roster_size?: number
          num_courts?: number
          pool_matches_per_team?: number | null
          price?: number
          published_at?: string | null
          registration_deadline?: string | null
          schedule_generated_at?: string | null
          schedule_published?: boolean
          skill_levels?: string[]
          start_date?: string
          status?: string
          team_mode?: string
          team_pins?: NonNullable<Json>
          team_size?: number | null
          teams_advance_per_pool?: number
          title?: string
          venmo_handle?: string | null
          warmup_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          awarded_at: string
          badge_type: string
          display_order: number | null
          display_tier: number | null
          id: string
          tier: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          awarded_at?: string
          badge_type: string
          display_order?: number | null
          display_tier?: number | null
          id?: string
          tier?: number
          user_id: string
        }
        Update: {
          awarded_at?: string
          badge_type?: string
          display_order?: number | null
          display_tier?: number | null
          id?: string
          tier?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_event_templates: {
        Row: {
          bring_items: Json | null
          created_at: string | null
          description: string | null
          id: string
          location: string | null
          max_attendees: number | null
          name: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bring_items?: Json | null
          created_at?: string | null
          description?: string | null
          id?: string
          location?: string | null
          max_attendees?: number | null
          name: string
          title: string
          user_id: string
        }
        Update: {
          bring_items?: Json | null
          created_at?: string | null
          description?: string | null
          id?: string
          location?: string | null
          max_attendees?: number | null
          name?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_event_templates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_reports: {
        Row: {
          context_id: string | null
          context_kind: string
          context_snapshot: string | null
          created_at: string
          details: string | null
          id: string
          reason: string
          reporter_id: string | null
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          context_id?: string | null
          context_kind: string
          context_snapshot?: string | null
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reporter_id?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          target_id: string
        }
        Update: {
          context_id?: string | null
          context_kind?: string
          context_snapshot?: string | null
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reporter_id?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_reports_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_reports_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_settings: {
        Row: {
          game_alerts: NonNullable<Json>
          hidden_feed: NonNullable<Json>
          home_city_id: string | null
          notification_prefs: Json | null
          reminder_lead_minutes: number
          reminder_leads: number[]
          saved_feed_filters: NonNullable<Json>
          seen_banners: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          game_alerts?: NonNullable<Json>
          hidden_feed?: NonNullable<Json>
          home_city_id?: string | null
          notification_prefs?: Json | null
          reminder_lead_minutes?: number
          reminder_leads?: number[]
          saved_feed_filters?: NonNullable<Json>
          seen_banners?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          game_alerts?: NonNullable<Json>
          hidden_feed?: NonNullable<Json>
          home_city_id?: string | null
          notification_prefs?: Json | null
          reminder_lead_minutes?: number
          reminder_leads?: number[]
          saved_feed_filters?: NonNullable<Json>
          seen_banners?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_settings_home_city_id_fkey"
            columns: ["home_city_id"]
            isOneToOne: false
            referencedRelation: "major_cities"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      event_attendees_attending: {
        Row: {
          event_id: string | null
          joined_at: string | null
          status: string | null
          team_number: number | null
          team_pinned: boolean | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          event_id?: string | null
          joined_at?: string | null
          status?: string | null
          team_number?: number | null
          team_pinned?: boolean | null
          user_id?: string | null
        }
        Update: {
          event_id?: string | null
          joined_at?: string | null
          status?: string | null
          team_number?: number | null
          team_pinned?: boolean | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_attendees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_attendees_waitlisted: {
        Row: {
          event_id: string | null
          joined_at: string | null
          status: string | null
          team_number: number | null
          team_pinned: boolean | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          event_id?: string | null
          joined_at?: string | null
          status?: string | null
          team_number?: number | null
          team_pinned?: boolean | null
          user_id?: string | null
        }
        Update: {
          event_id?: string | null
          joined_at?: string | null
          status?: string | null
          team_number?: number | null
          team_pinned?: boolean | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_attendees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_guests_attending: {
        Row: {
          added_by: string | null
          event_id: string | null
          id: string | null
          joined_at: string | null
          status: string | null
          team_number: number | null
          team_pinned: boolean | null
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          event_id?: string | null
          id?: string | null
          joined_at?: string | null
          status?: string | null
          team_number?: number | null
          team_pinned?: boolean | null
        }
        Update: {
          added_by?: string | null
          event_id?: string | null
          id?: string | null
          joined_at?: string | null
          status?: string | null
          team_number?: number | null
          team_pinned?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "event_guests_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_guests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_credits_open: {
        Row: {
          created_at: string | null
          event_id: string | null
          expires_at: string | null
          id: string | null
          reason: string | null
          reminded_days: number | null
          store_id: string | null
          user_id: string | null
          value_cents: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          event_id?: string | null
          expires_at?: string | null
          id?: string | null
          reason?: string | null
          reminded_days?: number | null
          store_id?: string | null
          user_id?: string | null
          value_cents?: number | null
        }
        Update: {
          created_at?: string | null
          event_id?: string | null
          expires_at?: string | null
          id?: string | null
          reason?: string | null
          reminded_days?: number | null
          store_id?: string | null
          user_id?: string | null
          value_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_credits_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_credits_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "payment_stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_credits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_tournament_invite: {
        Args: { p_invite_id: string }
        Returns: string
      }
      account_deletion_plan: { Args: { p_user: string }; Returns: Json }
      account_is_being_deleted: { Args: { p_user: string }; Returns: boolean }
      ad_free_offer: { Args: Record<PropertyKey, never>; Returns: Json }
      add_player_plus_one: {
        Args: { p_event_id: string; p_user_id: string }
        Returns: string
      }
      admin_metrics_events: {
        Args: { p_from?: string; p_to?: string }
        Returns: Json
      }
      admin_metrics_overview: {
        Args: { p_from?: string; p_to?: string }
        Returns: Json
      }
      admin_online_now: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_refund_metrics: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      admin_reports: {
        Args: { p_status?: string }
        Returns: {
          context_id: string
          context_kind: string
          context_snapshot: string
          created_at: string
          details: string
          id: string
          reason: string
          reporter_id: string
          reporter_username: string
          resolution_note: string
          resolved_at: string
          status: string
          target_id: string
          target_name: string
          target_open_reports: number
          target_username: string
        }[]
      }
      admin_resolve_report: {
        Args: { p_action: string; p_id: string; p_note?: string }
        Returns: undefined
      }
      admin_retention: { Args: { p_weeks?: number }; Returns: Json }
      admin_search_terms: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      admin_traffic_series: { Args: { p_minutes?: number }; Returns: Json }
      admin_user_activity: { Args: { p_user: string }; Returns: Json }
      admin_users: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_sort?: string
        }
        Returns: Json
      }
      admit_paid_player: {
        Args: { p_event_id: string; p_user_id: string }
        Returns: undefined
      }
      anonymize_old_usage: { Args: { p_days?: number }; Returns: number }
      app_heartbeat: {
        Args: {
          p_anon: string
          p_platform: string
          p_screen?: string
          p_session: string
          p_version?: string
        }
        Returns: undefined
      }
      app_version_key: { Args: { p_version: string }; Returns: number[] }
      applied_migration_names: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      award_badges_for: {
        Args: { p_notify?: boolean; p_user: string }
        Returns: {
          awarded_at: string
          badge_type: string
          display_order: number | null
          display_tier: number | null
          id: string
          tier: number
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "user_badges"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      award_event_points: { Args: Record<PropertyKey, never>; Returns: number }
      award_my_badges: {
        Args: Record<PropertyKey, never>
        Returns: {
          awarded_at: string
          badge_type: string
          display_order: number | null
          display_tier: number | null
          id: string
          tier: number
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "user_badges"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      badge_stats: {
        Args: { p_user: string }
        Returns: {
          stat: string
          value: number
        }[]
      }
      badge_tiers: {
        Args: Record<PropertyKey, never>
        Returns: {
          badge_type: string
          description: string
          label: string
          stat: string
          threshold: number
          tier: number
        }[]
      }
      build_public_tournament: { Args: { p_id: string }; Returns: Json }
      can_add_player: {
        Args: { p_me: string; p_target: string }
        Returns: boolean
      }
      can_read_chat_image: { Args: { p_name: string }; Returns: boolean }
      can_use_payment_store: { Args: { p_store_id: string }; Returns: boolean }
      cancel_event: { Args: { p_event_id: string }; Returns: string }
      cancel_friend_request: { Args: { p_user_id: string }; Returns: string }
      chat_topic_allowed: { Args: { p_topic: string }; Returns: boolean }
      check_credits: { Args: Record<PropertyKey, never>; Returns: number }
      check_rate_limit: {
        Args: { p_key: string; p_max: number; p_window_seconds: number }
        Returns: boolean
      }
      cheers_group_body: { Args: { p_data: Json }; Returns: string }
      cheers_group_data: {
        Args: { p_data: Json; p_giver: string; p_name: string; p_type: string }
        Returns: Json
      }
      claim_bring_item: {
        Args: { p_item_id: string; p_quantity?: number }
        Returns: number
      }
      club_color_readable: { Args: { p_hex: string }; Returns: boolean }
      club_colors_valid: { Args: { p_colors: string[] }; Returns: boolean }
      club_successor: {
        Args: { p_club: string; p_user: string }
        Returns: string
      }
      complete_tournament: {
        Args: { p_podium: Json; p_tournament_id: string }
        Returns: number
      }
      create_club_poll: {
        Args: {
          p_closes_at?: string
          p_club_id: string
          p_kind: string
          p_multi?: boolean
          p_notify?: boolean
          p_options: Json
          p_question: string
        }
        Returns: string
      }
      credit_problems: {
        Args: { p_store_id: string }
        Returns: {
          check_name: string
          detail: string
        }[]
      }
      credit_team_spot: { Args: { p_guest_id: string }; Returns: number }
      current_user_is_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      delete_account: {
        Args: { p_plan_hash: string; p_user: string }
        Returns: Json
      }
      dismiss_payment_item: {
        Args: { p_line_item_id: string; p_order_id: string; p_store_id: string }
        Returns: undefined
      }
      enforce_rate_limit: {
        Args: { p_key: string; p_max: number; p_window_seconds: number }
        Returns: undefined
      }
      event_has_others: {
        Args: { p_event_id: string; p_me: string }
        Returns: boolean
      }
      event_is_tournament: { Args: { p_event_id: string }; Returns: boolean }
      event_reminder_text: {
        Args: {
          p_location: string
          p_now?: string
          p_starts_at: string
          p_title: string
        }
        Returns: {
          body: string
          title: string
        }[]
      }
      expire_payment_credits: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      find_or_create_dm: { Args: { other_user_id: string }; Returns: string }
      free_agent_visible: { Args: { p_user: string }; Returns: boolean }
      friend_accept: {
        Args: { p_addressee: string; p_request_id: string; p_requester: string }
        Returns: undefined
      }
      friend_pair_lock: {
        Args: { p_a: string; p_b: string }
        Returns: undefined
      }
      game_alert_matches: {
        Args: {
          p_levels: string[]
          p_prefs: Json
          p_starts_at: string
          p_surface: string
        }
        Returns: boolean
      }
      get_account_deletion_preview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_ad_free_status: { Args: Record<PropertyKey, never>; Returns: Json }
      get_chat_unread_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_email_by_username: { Args: { p_username: string }; Returns: string }
      get_event_bring_list: {
        Args: { p_event_id: string }
        Returns: {
          claimed: number
          claimers: Json
          id: string
          label: string
          position: number
          quantity: number
          required: boolean
        }[]
      }
      get_event_card_attendee_previews: {
        Args: { p_event_ids: string[] }
        Returns: {
          avatar_url: string
          event_id: string
          first_name: string
          last_name: string
          user_id: string
          username: string
        }[]
      }
      get_feed_span: {
        Args: {
          p_end: string
          p_external_updated_since?: string
          p_start: string
        }
        Returns: Json
      }
      get_friends_going: {
        Args: { p_event_ids: string[] }
        Returns: {
          avatar_url: string
          event_id: string
          first_name: string
          is_best_friend: boolean
          user_id: string
          username: string
        }[]
      }
      get_my_conversations: {
        Args: Record<PropertyKey, never>
        Returns: {
          club_avatar_url: string
          club_id: string
          club_name: string
          conversation_id: string
          created_at: string
          last_message_at: string
          last_message_content: string
          last_message_deleted_at: string
          last_message_id: string
          last_message_image_url: string
          last_sender_first_name: string
          last_sender_id: string
          last_sender_last_name: string
          last_sender_username: string
          my_last_read_at: string
          other_user_avatar_url: string
          other_user_first_name: string
          other_user_id: string
          other_user_last_name: string
          other_user_selected_border: string
          other_user_username: string
          type: string
          unread_count: number
        }[]
      }
      get_played_with: {
        Args: { p_days?: number; p_event_id?: string; p_limit?: number }
        Returns: {
          avatar_url: string
          first_name: string
          games_together: number
          last_name: string
          last_played_at: string
          request_pending: boolean
          selected_border: string
          user_id: string
          username: string
        }[]
      }
      get_public_tournament: { Args: { p_id: string }; Returns: Json }
      health_problems: {
        Args: { p_probe_site?: boolean }
        Returns: {
          check_name: string
          detail: string
        }[]
      }
      ingest_schelagg_feed: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ingest_schelagg_program_rows: {
        Args: { feed: Json; run_at?: string }
        Returns: number
      }
      ingest_schelagg_programs: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ingest_schelagg_rows: {
        Args: { feed: Json; run_at?: string }
        Returns: number
      }
      is_app_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_club_owner: { Args: { p_club_id: string }; Returns: boolean }
      is_conversation_member: { Args: { conv_id: string }; Returns: boolean }
      is_event_host_or_cohost: {
        Args: { p_event_id: string }
        Returns: boolean
      }
      job_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          check_name: string
          detail: string
          failures_24h: number
          last_ok_at: string
          ok: boolean
        }[]
      }
      join_with_credit: { Args: { p_event_id: string }; Returns: string }
      join_with_team_pass: {
        Args: { p_event_id: string; p_names?: string[] }
        Returns: number
      }
      leave_paid_game: {
        Args: { p_choice: string; p_event_id: string }
        Returns: number
      }
      link_poll_event:
        | {
            Args: { p_event_id: string; p_post_id: string }
            Returns: undefined
          }
        | {
            Args: {
              p_event_id: string
              p_notify_voters: boolean
              p_option_id: string
              p_post_id: string
            }
            Returns: number
          }
      mark_all_conversations_read: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      mark_all_notifications_read: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      mark_conversation_read: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      mark_notification_read: {
        Args: { p_notification_id: string }
        Returns: undefined
      }
      metrics_bot_session: { Args: { p_session: string }; Returns: boolean }
      metrics_engaged_session: {
        Args: { p_heartbeats: number; p_session: string; p_user: string }
        Returns: boolean
      }
      metrics_passive_events: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      metrics_person: {
        Args: { p_anon: string; p_user: string }
        Returns: string
      }
      metrics_sessions: {
        Args: { p_from: string; p_to: string }
        Returns: {
          anon_id: string
          app_version: string
          engaged: boolean
          heartbeats: number
          id: string
          last_seen: string
          person: string
          platform: string
          screen: string
          started_at: string
          user_id: string
        }[]
      }
      metrics_storage_mb: { Args: Record<PropertyKey, never>; Returns: number }
      my_credit_expiry_for_event: {
        Args: { p_event_id: string }
        Returns: {
          credits: number
          expires_at: string
        }[]
      }
      my_credit_for_event: { Args: { p_event_id: string }; Returns: number }
      my_payment_credits: {
        Args: Record<PropertyKey, never>
        Returns: {
          expiries: Json
          spots: number
          store_id: string
          store_name: string
        }[]
      }
      new_game_alert_text: {
        Args: {
          p_count: number
          p_going: number
          p_location: string
          p_max: number
          p_source: string
          p_source_name: string
          p_starts_at: string
          p_title: string
        }
        Returns: {
          body: string
          title: string
        }[]
      }
      note_export_run: {
        Args: { p_detail?: string; p_kind: string }
        Returns: undefined
      }
      note_migration: { Args: { p_name: string }; Returns: undefined }
      note_search_term: {
        Args: {
          p_device: string
          p_region: string
          p_results: number
          p_scope: string
          p_term: string
        }
        Returns: undefined
      }
      notification_pref_enabled: {
        Args: {
          p_channel: string
          p_notification_type: string
          p_user_id: string
        }
        Returns: boolean
      }
      notify_added_player: {
        Args: {
          p_by: string
          p_event_id: string
          p_status: string
          p_team: boolean
          p_user_id: string
        }
        Returns: undefined
      }
      notify_closed_polls: { Args: Record<PropertyKey, never>; Returns: number }
      payment_credit_lifetime: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      payment_cron_secret: { Args: Record<PropertyKey, never>; Returns: string }
      payment_hold_minutes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      payment_refund_cutoff_hours: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      payment_store_key: { Args: { p_store_id: string }; Returns: string }
      payment_sync_work: { Args: { p_event_id?: string }; Returns: Json }
      plan_limit_problems: {
        Args: { p_usage?: Json }
        Returns: {
          check_name: string
          detail: string
        }[]
      }
      plan_limits: { Args: Record<PropertyKey, never>; Returns: Json }
      plan_usage: { Args: Record<PropertyKey, never>; Returns: Json }
      post_solo_teams: {
        Args: { p_teams: Json; p_tournament_id: string }
        Returns: number
      }
      program_free_agent_counts: {
        Args: { p_ids: string[] }
        Returns: {
          n: number
          program_id: string
        }[]
      }
      prune_search_terms: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      push_webhook_call: {
        Args: { p_function: string; p_record: Json; p_table: string }
        Returns: undefined
      }
      push_webhook_secret: { Args: Record<PropertyKey, never>; Returns: string }
      record_credit_day: { Args: { p_day?: string }; Returns: number }
      record_payment_matches: {
        Args: { p_matched: Json; p_store_id: string; p_unmatched: Json }
        Returns: number
      }
      record_payment_refunds: {
        Args: { p_refunds: Json; p_store_id: string }
        Returns: number
      }
      redeem_ad_free: { Args: Record<PropertyKey, never>; Returns: Json }
      release_bring_item: { Args: { p_item_id: string }; Returns: undefined }
      release_expired_payment_holds: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      remind_open_team_spots: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      remind_payment_holds: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      remove_added_player: {
        Args: { p_event_id: string; p_user_id: string }
        Returns: undefined
      }
      remove_friend: { Args: { p_user_id: string }; Returns: string }
      remove_payment_store: { Args: { p_store_id: string }; Returns: undefined }
      replace_tournament_schedule: {
        Args: { p_matches: Json; p_pools?: Json; p_tournament_id: string }
        Returns: number
      }
      report_user: {
        Args: {
          p_context_id: string
          p_details?: string
          p_kind: string
          p_reason: string
          p_target: string
        }
        Returns: string
      }
      resolve_refund_request: {
        Args: { p_action: string; p_id: string }
        Returns: undefined
      }
      respond_friend_request: {
        Args: { p_accept: boolean; p_request_id: string }
        Returns: string
      }
      rollup_app_events: { Args: { p_days?: number }; Returns: number }
      rollup_app_events_hourly: { Args: { p_hours?: number }; Returns: number }
      rollup_app_online: { Args: { p_days?: number }; Returns: number }
      rollup_app_online_hourly: { Args: { p_hours?: number }; Returns: number }
      roster_problems: {
        Args: Record<PropertyKey, never>
        Returns: {
          check_name: string
          detail: string
        }[]
      }
      run_health_alerts: { Args: { p_probe_site?: boolean }; Returns: number }
      sample_app_online: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      save_court_queue: {
        Args: {
          p_courts: number
          p_ended?: boolean
          p_event_id: string
          p_expected: number
          p_rule: string
          p_state: Json
          p_stay_max: number
        }
        Returns: Json
      }
      save_event: {
        Args: {
          p_dates: string[]
          p_edit_id: string
          p_event: Json
          p_tag_ids?: string[]
        }
        Returns: string[]
      }
      save_event_bring_items: {
        Args: { p_event_id: string; p_items: Json }
        Returns: undefined
      }
      save_payment_store: {
        Args: {
          p_club: string
          p_domain: string
          p_key: string
          p_name: string
          p_owner: string
        }
        Returns: string
      }
      save_tournament: {
        Args: { p_rules?: Json; p_tournament: Json }
        Returns: string
      }
      schelagg_safe_date: { Args: { v: string }; Returns: string }
      schema_fingerprint: { Args: Record<PropertyKey, never>; Returns: Json }
      schema_fingerprint_uncached: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      schema_pending_changes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      search_feed: {
        Args: { q: string; region?: string; scope?: string }
        Returns: Json
      }
      search_members: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          avatar_url: string
          created_at: string
          first_name: string
          id: string
          last_name: string
          position: string[]
          selected_border: string
          skill_level: string
          username: string
        }[]
      }
      search_score: { Args: { p_q: string; p_text: string }; Returns: number }
      search_term_normalized: { Args: { p_text: string }; Returns: string }
      send_event_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      send_friend_request: { Args: { p_user_id: string }; Returns: string }
      send_kudos_reminders: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      send_new_game_alerts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      set_best_friend: {
        Args: { p_best: boolean; p_user_id: string }
        Returns: boolean
      }
      set_club_game_alerts: {
        Args: { p_club_id: string; p_on: boolean }
        Returns: undefined
      }
      set_event_payment_link: {
        Args: {
          p_event_id: string
          p_price_cents: number
          p_product_id: string
          p_product_title: string
          p_product_url: string
          p_store_id: string
          p_variant_id: string
        }
        Returns: undefined
      }
      set_event_team_pass: {
        Args: {
          p_event_id: string
          p_price_cents: number
          p_product_id: string
          p_product_title: string
          p_product_url: string
          p_spots: number
          p_store_id: string
          p_variant_id: string
        }
        Returns: undefined
      }
      set_no_show: {
        Args: { p_event_id: string; p_user_id: string; p_value: boolean }
        Returns: undefined
      }
      set_payment_alt_email: {
        Args: { p_email: string; p_event_id: string }
        Returns: undefined
      }
      set_payment_store_refunds: {
        Args: { p_can_read: boolean; p_store_id: string }
        Returns: undefined
      }
      set_running_late: {
        Args: { p_event_id: string; p_minutes: number }
        Returns: undefined
      }
      set_team_spot_name: {
        Args: { p_guest_id: string; p_name: string }
        Returns: undefined
      }
      set_team_spot_player: {
        Args: { p_guest_id: string; p_user_id: string }
        Returns: undefined
      }
      settle_unplayable_payment: {
        Args: { p_hold_id: string; p_reason: string }
        Returns: undefined
      }
      skelly_api_key: { Args: Record<PropertyKey, never>; Returns: string }
      skelly_api_key_hash: { Args: Record<PropertyKey, never>; Returns: string }
      skelly_cities: { Args: Record<PropertyKey, never>; Returns: string[] }
      skelly_v1: { Args: { path: string }; Returns: Json }
      skelly_v1_all: { Args: { path: string }; Returns: Json }
      store_open_credits: { Args: { p_store_id: string }; Returns: Json }
      text_is_objectionable: { Args: { p_text: string }; Returns: boolean }
      tournament_open_to_me: { Args: { p_id: string }; Returns: boolean }
      tournament_registration_check: {
        Args: {
          p_player: string
          p_tournament: Omit<
            Database["public"]["Tables"]["tournaments"]["Row"],
            Database["public"]["Tables"]["tournaments"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      unnote_migration: { Args: { p_name: string }; Returns: undefined }
      update_tournament: {
        Args: {
          p_id: string
          p_new_host?: string
          p_rules?: Json
          p_tournament?: Json
        }
        Returns: number
      }
      valid_phase_rules: { Args: { p: Json }; Returns: Json }
      vote_club_poll: {
        Args: { p_option_ids: string[]; p_post_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
